/* Campfire, pixel edition: the inside of the old church, painted pixel by pixel when the page loads.
   A dark slate nave under a glowing rose window: crimson glass on the left, gold on the right, a red
   carpet up the middle and hard-edged shafts of violet light.

   Everything is painted twice: once in its own colours, and once as the light it gives off (glass,
   lamps, and the cool edge that window light leaves on stone). A third picture says what colour of light
   falls on every spot, so the red carpet turns magenta where the violet lands.

   Positions are given in the room's own units (0 to 1000 across, 0 to 1440 down; two to an art pixel).
   The walls rise EXT units above the top of the room, and the doorstep runs SILL units below it. */
window.PixelChurch = (function () {
  'use strict';
  const P = window.PixelArt, { Buf, hex, ramp, mix, clamp, noise, fbm, hash, rng, canvas } = P;
  const EXT = 200, SILL = 120, W = 500, H = (1440 + EXT + SILL) / 2;
  const X = v => v / 2, Y = v => (v + EXT) / 2;
  const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  const R = {
    col: ramp('#23242f', '#3e4252', '#5b6474', '#7b8896', '#a0aeb6', '#c6d2d2'),
    slate: ramp('#1b1b28', '#2f3140', '#464a5a', '#5f6675', '#7d8794', '#a2aeb6'),
    blue: ramp('#141a30', '#24304e', '#36486c', '#4d6589', '#6b88a6', '#97b4c6'),
    floor: ramp('#3a3c4e', '#5c6072', '#7a7f90', '#949aa8', '#b0b6c0', '#ccd0d6'),
    warm: ramp('#2e2028', '#4c343a', '#6a4a48', '#87625a', '#a57f70'),
    wood: ramp('#24101a', '#431f26', '#61302f', '#7e4239', '#9f5c4a', '#c98a68'),
    red: ramp('#5c1426', '#8a1f30', '#b32a38', '#d23c42', '#e8605a', '#f69a86'),
    gold: ramp('#4a2a24', '#7d4f2a', '#b57f34', '#dcab4a', '#f4d37c', '#fff0ba'),
    robe: ramp('#3a3a50', '#5c5e78', '#8486a0', '#aeb0c4', '#d4d6e2')
  };
  const G = {   // glass, as light
    crimson: ramp('#8c1430', '#c4203a', '#e8354a', '#f65f62', '#ffb0a4'),
    rose: ramp('#8a2450', '#c03a68', '#e4607e', '#f58c98', '#ffd0cc'),
    gold: ramp('#9a5a1e', '#cf8a2a', '#f0b53e', '#ffd566', '#fff0b4'),
    violet: ramp('#46307e', '#6a4cb4', '#8f6cd8', '#b494f0', '#dccaff'),
    sky: ramp('#2c5a8c', '#4c8cc0', '#7ab8e4', '#a8dcf6', '#e0f6ff'),
    dusk: ramp('#171a3a', '#20254c', '#2a3060', '#363e74', '#465088')
  };
  const TEAL = [34, 62, 84], LILAC = [92, 56, 128], PINK = [150, 44, 72];

  // a pair of pictures: colours and light
  class Pair {
    constructor(w, h) { this.w = w; this.h = h; this.b = new Buf(w, h); this.e = new Buf(w, h); }
    put(x, y, c, e) { this.b.put(x, y, c); if (e) this.e.put(x, y, e); else this.e.del(x | 0, y | 0); }
    glow(x, y, e) { x |= 0; y |= 0; if (this.b.has(x, y)) { const i = (y * this.w + x) * 4, c = this.e.c; this.e.put(x, y, [Math.min(255, (c[i + 3] ? c[i] : 0) + e[0]), Math.min(255, (c[i + 3] ? c[i + 1] : 0) + e[1]), Math.min(255, (c[i + 3] ? c[i + 2] : 0) + e[2])]); } }
    rect(x, y, w, h, c, e) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, typeof c === 'function' ? c(i, j) : c, e); }
    // ax, ay: the pixel that stands on the ground. s and m are the same here: the light layer, black where nothing glows
    bake(ax, ay) {
      const out = { w: this.w, h: this.h, ax, ay, a: canvas(this.w, this.h), s: canvas(this.w, this.h) };
      const A = new ImageData(this.w, this.h), S = new ImageData(this.w, this.h);
      for (let k = 0; k < A.data.length; k += 4) {
        if (!this.b.c[k + 3]) continue;
        const lit = this.e.c[k + 3];
        for (let q = 0; q < 3; q++) { A.data[k + q] = this.b.c[k + q]; S.data[k + q] = lit ? this.e.c[k + q] : 0; }
        A.data[k + 3] = S.data[k + 3] = 255;
      }
      out.a.getContext('2d').putImageData(A, 0, 0); out.s.getContext('2d').putImageData(S, 0, 0); out.m = out.s;
      return out;
    }
    outline(c) { this.b.outline(c); return this; }
    // window light catches the edges of standing things: one colour from the left, one from the right
    rim(l, r, top) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (!this.b.has(x, y)) continue;
        if (l && !this.b.has(x - 1, y)) this.glow(x, y, l);
        if (r && !this.b.has(x + 1, y)) this.glow(x, y, r);
        if (top && !this.b.has(x, y - 1)) this.glow(x, y, top);
      }
      return this;
    }
  }

  // ---------- stonework ----------
  // which block of the wall a pixel belongs to, and how light it is (0 to 5)
  function masonry(x, y, seed, cw = 17, ch = 8) {
    const row = Math.floor(y / ch), off = Math.floor(hash(row, 3, seed) * cw), q = x + off + 4000, col = Math.floor(q / cw), ix = q - col * cw, iy = y - row * ch, h = hash(col, row, seed);
    if (iy === 0 || (ix === 0 && h > 0.12)) return { k: 0.4, h, m: 1 };
    let k = 2 + (h < 0.2 ? -0.8 : h > 0.78 ? 0.8 : 0) + (noise(x / 7, y / 5, seed + 3) - 0.5) * 1.7;
    if (iy === 1 && h > 0.35) k += 0.8; if (iy === ch - 1) k -= 0.6;
    if (noise(x / 15, y / 11, seed + 8) > 0.68) k -= 0.9;
    return { k, h, m: 0 };
  }
  const tone = (ramp, k) => ramp[clamp(Math.round(k), 0, ramp.length - 1)];
  function stone(x, y, seed, ramp, lift = 0, cw, ch) {
    const m = masonry(x, y, seed, cw, ch);
    return tone(m.h > 0.44 && m.h < 0.5 ? R.warm : ramp, m.k + lift);
  }

  // ---------- glass ----------
  // is (dx, up) inside a pointed arch this wide and high? dx from its middle, up from its foot
  function inArch(dx, up, w, h) {
    const hw = w / 2; if (up < 0 || Math.abs(dx) > hw || up > h) return false;
    const sh = h - w * 0.9; if (up <= sh) return true;
    return Math.hypot(Math.abs(dx) + hw * 0.62, (up - sh) * 0.985) <= hw * 1.62;
  }
  // the rose window's colours at (u, v), both -1 to 1. null is stone or lead.
  function roseGlass(u, v) {
    const r = Math.hypot(u, v), a = Math.atan2(v, u) + Math.PI / 12, n = 12, seg = Math.PI * 2 / n;
    if (r > 0.98) return null;
    if (r < 0.17) return G.violet[r < 0.08 ? 4 : 3];
    if (r < 0.23) return null;
    const i = ((Math.round(a / seg) % n) + n) % n, da = a - Math.round(a / seg) * seg, side = Math.abs(da) * r;
    if (r < 0.6) {                                             // twelve petals
      const half = Math.min(r * seg / 2 - 0.035, 0.115 * Math.sqrt(Math.max(0, 1 - Math.pow((r - 0.42) / 0.19, 4))));
      if (side > half) return null;
      const g = [G.sky, G.violet, G.sky, G.gold][i % 4]; return g[r > 0.5 ? 3 : r < 0.32 ? 2 : 3 - (da > 0 ? 1 : 0)];
    }
    const cx = Math.cos(da) * r - 0.765, cy = Math.sin(da) * r, d = Math.hypot(cx, cy);
    if (d < 0.142) { const g = [G.crimson, G.violet, G.sky, G.crimson, G.rose, G.sky][i % 6]; return g[d < 0.05 ? 4 : cy < 0 ? 3 : 2]; }
    // little lights in the gaps
    const b = a + seg / 2, j = Math.round(b / seg), db = b - j * seg, ex = Math.cos(db) * r, ey = Math.sin(db) * r;
    if (Math.hypot(ex - 0.9, ey) < 0.062) return G.crimson[3]; if (Math.hypot(ex - 0.665, ey) < 0.055) return (j % 2 ? G.violet : G.gold)[3];
    return null;
  }
  function rose(p, cx, cy, r, edge) {
    for (let y = -r - 4; y <= r + 4; y++) for (let x = -r - 4; x <= r + 4; x++) {
      const d = Math.hypot(x, y); if (d > r + 4) continue;
      if (d > r) { p.put(cx + x, cy + y, tone(R.blue, d > r + 2.6 ? 1 : 3.4 - (y > 0 ? 1 : 0)), y < 0 ? dim(TEAL, 0.5) : edge); continue; }
      const c = roseGlass(x / r, y / r);
      p.put(cx + x, cy + y, c ? dim(c, 0.35) : R.slate[1], c ? c : [26, 14, 34]);
    }
  }
  // a tall pointed window: pal is its glass, frame its stone
  function lancet(p, cx, foot, w, h, pal, seed, o = {}) {
    const k = o.glow === undefined ? 1 : o.glow;
    for (let up = -3; up <= h + 3; up++) for (let dx = -w / 2 - 3; dx <= w / 2 + 3; dx++) {
      const x = Math.round(cx + dx), y = Math.round(foot - up), inside = inArch(dx, up, w, h);
      if (!inside) { if (inArch(dx, up + 2, w + 5, h + 5)) p.put(x, y, tone(o.stone || R.slate, dx > 0 ? 3.6 : 2.6), dx > 0 ? dim(pal[1], 0.24 * k) : dim(TEAL, 0.4)); continue; }
      const q = Math.round(dx + w / 2), mull = w > 18 && Math.abs(dx) < 0.9 && up < h * 0.66, bar = up % 13 === 0 && up > 2;
      if (mull) { p.put(x, y, R.slate[2], dim(pal[0], 0.35 * k)); continue; }
      const cu = Math.floor(q / 4), cv = Math.floor((up + (cu & 1) * 3) / 6), n = hash(cu, cv, seed), t = up / h;
      let i = 1.5 + n * 1.5 + (t > 0.55 ? 0.7 : 0) - (t < 0.12 ? 0.8 : 0);
      // a pale figure in the middle of each light
      const lx = w > 18 ? Math.abs(Math.abs(dx) - w / 4) : Math.abs(dx);
      if (o.figure !== false && t > 0.14 && t < 0.56 && lx < 2.6 - Math.max(0, t - 0.3) * 3) i += 1.2;
      if (o.figure !== false && Math.hypot(lx, (t - 0.61) * h) < 1.9) i = 4;
      let c = tone(pal, i);
      if (o.accent && n > 0.86) c = o.accent[2 + (cv & 1)];
      const lead = bar || (hash(cu, cv, seed + 4) > 0.62 && q % 4 === 0);
      p.put(x, y, dim(c, 0.35), dim(c, (lead ? 0.42 : 1) * k));
    }
  }

  // ---------- the room ----------
  // L: the places the game cares about, in room units
  function room(L) {
    const p = new Pair(W, H), FL = Math.round(Y(1416)), foot = Math.round(Y(430)), apFoot = Math.round(Y(240)), side = Math.round(Y(330)), cross = Math.round(Y(680));
    p.rect(0, 0, W, H, R.slate[0].map(v => v * 0.45));

    // ---- floors ----
    // flagstones: squares seen from above, some of them cut in two, a few warm ones among the slate
    const slab = (x, y, cw, ch, seed, lift, check) => {
      const row = Math.floor(y / ch), q = x + 2000, col = Math.floor(q / cw), h = hash(col, row, seed), cut = hash(col, row, seed + 1);
      let ix = q % cw, iy = y - row * ch, half = 0;
      if (cut > 0.84) { half = ix >= cw >> 1 ? 1 : 0; ix %= cw >> 1; } else if (cut < 0.12) { half = iy >= ch >> 1 ? 1 : 0; iy %= ch >> 1; }
      let k = 2.3 + lift + ((col + row) & 1 ? check : 0) + (hash(col * 2 + half, row, seed + 2) - 0.5) * 0.9 + (noise(x / 8, y / 5, seed) - 0.5) * 1.3;
      if (!ix || !iy) k -= hash(x >> 2, y >> 2, 3) > 0.12 ? 1.5 : 0.4;
      return tone(h > 0.95 ? R.warm : R.floor, k);
    };
    for (let y = apFoot - 2; y < FL; y++) for (let x = 20; x < 480; x++) {
      let c = null;
      if (y >= cross && x >= 142 && x < 358) c = slab(x + 8, y, 18, 13, 5, 0.1, 0.95);
      else if (y >= foot && y < cross && x >= 150 && x < 350) c = slab(x + 14, y, 20, 14, 6, 0.7, 0.7);
      else if (y >= foot) c = slab(x, y, 26, 18, 7, -0.1, 0);
      else if (x >= 159 && x < 341) {
        const w = x < 200 ? side - (x - 159) * (side - apFoot) / 41 : x > 300 ? apFoot + (x - 300) * (side - apFoot) / 41 : apFoot;
        if (y >= w - 1) c = ((Math.floor(x / 8) + Math.floor(y / 6)) & 1) ? tone(R.floor, 2.2 + noise(x / 5, y / 4, 9)) : tone(R.blue, 2 + noise(x / 5, y / 4, 8));
      }
      if (c) p.put(x, y, c);
    }
    // the steps up to the altar
    for (let s = 0; s < 3; s++) for (let x = 159; x < 341; x++) { const y = foot - 15 + s * 5; for (let j = 0; j < 5; j++) p.put(x, y + j, tone(R.floor, j === 0 ? 4.6 : j < 3 ? 3.2 - (hash(x >> 3, s, 4) > 0.7 ? 1 : 0) : 1), j === 0 ? [16, 14, 30] : null); }
    // cracks, and grave slabs let into the aisles
    const r = rng(77);
    for (let i = 0; i < 64; i++) { let x = 24 + r() * 452, y = foot + 4 + r() * (FL - foot - 12); for (let q = 0; q < 6 + r() * 12; q++) { p.put(x, y, R.floor[0]); x += r() < 0.6 ? 1 : 0; y += r() < 0.5 ? 1 : r() < 0.2 ? -1 : 0; } }
    for (const [gx, gy] of [[150, 770], [150, 880], [850, 760], [860, 1260], [140, 1150]]) {
      const x0 = Math.round(X(gx)) - 13, y0 = Math.round(Y(gy)) - 9;
      for (let y = 0; y < 18; y++) for (let x = 0; x < 26; x++) { const e = !x || !y || x === 25 || y === 17, f = (x === 3 || x === 22) && y > 2 && y < 15 || (y === 3 || y === 14) && x > 2 && x < 23; p.put(x0 + x, y0 + y, tone(R.floor, e ? 0 : f ? 1 : 1.9 + noise(x / 4, y / 3, gx))); }
      p.rect(x0 + 12, y0 + 5, 2, 8, R.floor[4]); p.rect(x0 + 9, y0 + 7, 8, 2, R.floor[4]);
    }
    // grass and flowers under the hole in the roof
    {
      const mx = X(L.moon[0]), my = Y(L.moon[1]);
      for (let y = -24; y <= 24; y++) for (let x = -46; x <= 46; x++) {
        const px = Math.round(mx + x), py = Math.round(my + y), d = Math.hypot(x / 36, y / 17) + (noise(px / 6, py / 4, 3) - 0.5) * 0.95; if (d > 0.98 || px < 21) continue;
        if (d > 0.72 && hash(px >> 1, py, 5) > 0.55) continue;
        p.put(px, py, tone(P.C.pine, (d > 0.7 ? 1.2 : 2.2) + noise(px / 4, py / 3, 3) * 1.9));
      }
      const near = () => { const a = r() * 6.283, d = Math.sqrt(r()) * 0.82; return [Math.round(mx + Math.cos(a) * d * 31), Math.round(my + Math.sin(a) * d * 13)]; };
      for (let i = 0; i < 110; i++) { const [x, y] = near(), h = 2 + Math.floor(r() * 3); for (let q = 0; q < h; q++) p.put(x + (q > 1 ? (i & 1) : 0), y - q, tone(i % 3 ? P.C.pine : P.C.leaf, 2 + q)); }
      for (let i = 0; i < 15; i++) { const [x, y] = near(), c = [hex('#f4e6ff'), hex('#f4e6ff'), hex('#ffd76b')][i % 3]; p.put(x, y, c, dim(c, 0.2)); p.put(x + 1, y, c, dim(c, 0.2)); p.put(x, y - 1, c, dim(c, 0.2)); p.put(x, y + 1, P.C.pine[3]); }
      for (let i = 0; i < 9; i++) { const a = 0.6 + i * 0.7, x = Math.round(mx + Math.cos(a) * 39), y = Math.round(my + Math.sin(a) * 18), w = 4 + Math.floor(r() * 5); if (x < 24) continue; p.rect(x, y, w, 4, (u, v) => tone(R.floor, v === 0 ? 4.6 : v === 3 ? 0.4 : 2.8 - u / w)); }
    }
    // a chandelier that came down long ago
    { const cx = 420, cy = Y(990); for (let i = 0; i < 160; i++) { const a = i / 160 * 6.283; if ((a > 2.6 && a < 3.1) || (a > 5.6 && a < 6)) continue; const x = cx + Math.cos(a) * 27, y = cy + Math.sin(a) * 8 + Math.cos(a) * 3; p.rect(Math.round(x), Math.round(y), 2, 2, R.slate[0]); p.put(x, y - 1, R.slate[3], dim(TEAL, 0.5)); } for (let i = 0; i < 6; i++) p.rect(Math.round(cx - 24 + r() * 48), Math.round(cy - 4 + r() * 12), 1, 4, hex('#d9cfe0')); for (let i = 0; i < 20; i++) p.put(cx - 10 - i * 1.6, cy - 4 - Math.sin(i / 6) * 6, R.slate[i & 1 ? 3 : 0]); }
    // chips of stone, and autumn leaves blown in at the door
    for (let i = 0; i < 90; i++) { const x = 24 + r() * 450, y = foot + 6 + r() * (FL - foot - 14); p.put(x, y, R.floor[4]); p.put(x + 1, y, R.floor[3]); p.put(x, y + 1, R.floor[0]); }

    // ---- the carpet, from the door to the foot of the altar ----
    for (let y = Math.round(Y(346)); y < FL; y++) for (let x = 233; x < 267; x++) {
      const e = Math.min(x - 233, 266 - x), fray = hash(y >> 1, x < 250 ? 1 : 2, 21); if (e === 0 && fray > 0.4) continue;
      const step = y >= foot - 15 && y < foot ? (y - foot + 15) % 5 : -1;
      const n = noise((x + 40) / 9, y / 1.7, 33), wear = noise(x / 7, y / 6, 44);
      let k = 2.5 + (n - 0.5) * 2.4 - (e < 2 ? 1.2 : 0) + (step === 0 ? 1.2 : step > 2 ? -1.4 : 0);
      if (e === 3) { p.put(x, y, hash(x, y >> 1, 5) > 0.28 ? R.gold[2] : R.red[1]); continue; }
      if (wear > 0.83 && e > 4 && step < 0 && y > cross) { p.put(x, y, tone(R.floor, 2 + n)); continue; }
      p.put(x, y, tone(R.red, k));
    }
    for (let i = 0; i < 90; i++) { const x = Math.round(250 + (r() + r() - 1) * 90), y = Math.round(FL - 4 - Math.pow(r(), 1.5) * 130), c = [P.C.maple[3], P.C.gold[3], P.C.rust[2]][i % 3]; p.put(x, y, c); p.put(x + 1, y, c); if (i % 2) p.put(x, y - 1, c); }

    // ---- walls ----
    const wall = (x0, x1, f0, f1, ramp, seed, top = 0) => { for (let x = x0; x < x1; x++) { const f = Math.round(f0 + (f1 - f0) * (x - x0) / (x1 - x0)); for (let y = top; y < f; y++) p.put(x, y, stone(x, y - f + 400, seed, ramp, y > f - 3 ? -1.2 : (y - f) > -14 ? -0.4 : 0)); } };
    wall(200, 300, apFoot, apFoot, R.blue, 11); wall(159, 200, side, apFoot, R.blue, 12); wall(300, 341, apFoot, side, R.blue, 13);
    wall(20, 150, foot, foot, R.slate, 14); wall(350, 480, foot, foot, R.slate, 15);
    // tall clustered shafts at the corners of the apse
    const shaft = (x0, w, y0, y1, l, r2, ramp = R.slate) => { for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const u = x / (w - 1), j = (y + x0) % 23 === 0; p.put(x0 + x, y, tone(ramp, j ? 0.6 : 1 + Math.sin(u * 3.1) * 2 + (noise(x0 + x, y / 7, 5) - 0.5)), x === 0 && l ? l : x === w - 1 && r2 ? r2 : null); } };
    for (const [x0, a, b] of [[150, dim(PINK, 0.5), dim(LILAC, 0.8)], [341, dim(TEAL, 0.9), dim(PINK, 0.4)]]) { shaft(x0, 5, 0, foot, a, null); shaft(x0 + 5, 4, 0, foot, null, b); }
    for (const x0 of [198, 299]) shaft(x0, 3, 0, apFoot, dim(TEAL, 0.8), dim(LILAC, 0.7), R.blue);
    // ribs of the vault springing up round the rose
    const roseY = Math.round(Y(L.rose[1])), roseR = L.rose[2] / 2, boss = roseY - 53;
    const rib = (x0, y0, x1, y1, bend, ramp, e) => { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.3); for (let i = 0; i <= n; i++) { const t = i / n, x = Math.round(x0 + (x1 - x0) * Math.pow(t, bend)), y = Math.round(y0 + (y1 - y0) * t); p.rect(x, y, 2, 2, ramp[3], e); p.put(x + 2, y, ramp[1]); p.put(x + 2, y + 1, ramp[0]); } };
    // the vault: ribs springing from the shafts to a carved boss over the rose, and on up into the dark
    for (const [x0, e] of [[200, dim(TEAL, 0.8)], [298, dim(LILAC, 0.7)]]) { rib(x0, roseY + 14, 249, boss, 1.75, R.blue, e); rib(249, boss, x0 < 250 ? 206 : 292, 0, 0.8, R.blue, dim(e, 0.7)); rib(249, boss, x0 < 250 ? 162 : 336, boss - 12, 0.9, R.blue, dim(e, 0.5)); }
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.abs(x) + Math.abs(y) < 6) p.put(250 + x, boss + y, tone(R.gold, Math.abs(x) + Math.abs(y) < 2 ? 4 : 2.4 - x * 0.2), dim(R.gold[2], 0.3));
    // the rose, and three tall lights under it (asleep until the organ wakes them)
    rose(p, 250, roseY, roseR, [60, 24, 70]);
    for (const q of L.panes) lancet(p, X(q.x), Math.round(Y(q.y)), q.w / 2, q.h / 2, G.dusk, 60 + q.x, { figure: false, stone: R.blue, glow: 0.8 });
    // narrow windows in the slanting walls
    lancet(p, 180, Math.round(Y(176)), 11, 52, G.violet, 64, { figure: false, stone: R.blue, glow: 0.75 }); lancet(p, 320, Math.round(Y(176)), 11, 52, G.rose, 65, { figure: false, stone: R.blue, glow: 0.8 });
    // the carved screen behind the altar: seven niches (each sings one note when the windows wake)
    {
      const y1 = apFoot, y0 = Math.round(Y(158));
      for (let y = y0; y < y1; y++) for (let x = 205; x < 295; x++) p.put(x, y, tone(R.blue, y < y0 + 2 ? 4 : 2.4 + (noise(x / 3, y / 6, 7) - 0.5) + (x % 12 === 0 ? 0.6 : 0)), y === y0 ? dim(LILAC, 0.6) : null);
      for (let x = 206; x < 294; x += 3) p.put(x, y0 + 3, R.gold[3], dim(R.gold[2], 0.18));
      for (const n of L.niches) {
        const cx = X(n[0]), f = Math.round(Y(n[1]));
        for (let up = -1; up <= 28; up++) for (let dx = -6; dx <= 6; dx++) { const x = Math.round(cx + dx), y = f - up; if (inArch(dx, up, 9, 26)) p.put(x, y, up > 20 ? R.blue[0] : [16, 14, 28]); else if (inArch(dx, up, 11, 28)) p.put(x, y, dx > 0 ? R.blue[5] : R.blue[4], dx > 0 ? dim(LILAC, 0.45) : null); }
        for (let up = 1; up < 13; up++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) < 2.4 - up * 0.09) p.put(Math.round(cx + dx), f - up, tone(R.blue, dx > 0 ? 3 : 2)); p.rect(Math.round(cx) - 1, f - 16, 2, 3, R.blue[4]);
        p.put(Math.round(cx), f - 30, R.gold[3], dim(R.gold[3], 0.3)); p.put(Math.round(cx), f - 31, R.gold[4], dim(R.gold[3], 0.4));
      }
    }
    // upper storeys either side: crimson windows over a dark gallery
    const gallery = (x0, x1) => {
      const g0 = Math.round(Y(104)), g1 = Math.round(Y(164));
      for (const y of [g0 - 4, g1 + 1]) for (let x = x0; x < x1; x++) { p.put(x, y, R.slate[4], dim(TEAL, 0.55)); p.put(x, y + 1, R.slate[2]); p.put(x, y + 2, R.slate[0]); }
      for (let cx = x0 + 8; cx < x1 - 4; cx += 13) for (let up = 0; up <= 25; up++) for (let dx = -6; dx <= 6; dx++) { const x = cx + dx, y = g1 - up; if (inArch(dx, up, 9, 23)) p.put(x, y, up < 8 ? (up === 7 ? R.slate[3] : dx % 2 ? R.slate[0] : R.slate[2]) : [15, 13, 24], up === 7 ? dim(PINK, 0.25) : null); else if (inArch(dx, up, 11, 25)) p.put(x, y, tone(R.slate, dx > 0 ? 3.6 : 2.4), dx > 3 ? dim(TEAL, 0.4) : null); }
    };
    gallery(20, 150); gallery(350, 480);
    const cl = Math.round(Y(82));
    for (const [a, b] of [[21, 148], [350, 477]]) for (const [f, t, e] of [[a, (a + b) / 2, dim(TEAL, 0.55)], [b, (a + b) / 2, dim(LILAC, 0.45)]]) rib(f, cl - 62, t, 6, 1.9, R.slate, e);
    lancet(p, 55, cl, 24, 80, G.crimson, 71, { accent: G.rose }); lancet(p, 114, cl, 24, 80, G.crimson, 72, { accent: G.violet });
    lancet(p, 386, cl, 24, 80, G.crimson, 73, { accent: G.rose }); lancet(p, 445, cl, 24, 80, G.rose, 74, { accent: G.gold });
    // the side chapel: a red window, and a stone angel in a niche
    lancet(p, 55, Math.round(Y(390)), 29, 75, G.crimson, 66, { accent: G.gold });
    {
      const cx = 114, f = Math.round(Y(406));
      for (let up = -2; up <= 62; up++) for (let dx = -16; dx <= 16; dx++) { if (inArch(dx, up, 27, 58)) p.put(cx + dx, f - up, [17 + up / 8, 15 + up / 9, 30 + up / 5]); else if (inArch(dx, up, 31, 62)) p.put(cx + dx, f - up, tone(R.slate, dx < 0 ? 4.2 : 2.4), dx < 0 ? dim(PINK, 0.4) : dim(TEAL, 0.4)); }
      p.rect(cx - 12, f - 3, 24, 4, R.slate[4]); p.rect(cx - 12, f + 1, 24, 1, R.slate[1]);
      const body = (up, dx) => up < 30 ? Math.abs(dx) < 6.4 - up * 0.1 : up < 34 ? Math.abs(dx) < 3 : Math.hypot(dx, up - 36) < 3.3;
      const wing = (up, dx) => { const a = Math.abs(dx); return up > 10 && up < 38 && a > 2 && a < 3 + Math.sin((up - 10) / 28 * 2.6) * 8.4; };
      for (let up = 4; up < 40; up++) for (let dx = -13; dx <= 13; dx++) { const w = wing(up, dx), q = body(up, dx); if (!w && !q) continue; const k = q ? 3 + (dx < 0 ? 0.8 : -0.6) - (Math.abs(dx) % 3 === 2 && up < 26 ? 0.8 : 0) : 2 + (dx < 0 ? 0.8 : 0) - ((up + Math.abs(dx)) % 4 === 0 ? 1 : 0); p.put(cx + dx, f - up, tone(R.robe, k), dx < 0 ? dim(PINK, q ? 0.28 : 0.4) : null); }
      p.rect(cx - 1, f - 26, 2, 5, R.robe[4]); for (let a = -5; a <= 5; a++) p.put(cx + a, f - 41 - (Math.abs(a) < 3 ? 1 : 0), R.gold[3], dim(R.gold[3], 0.45));
    }
    // the pipe organ under a little golden rose
    {
      const f = foot, c0 = 374;
      for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) { const d = Math.hypot(x, y); if (d > 14) continue; if (d > 11) continue; const a = Math.atan2(y, x), lead = Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) > 0.42 && d > 3.4 || Math.abs(d - 3.8) < 0.6; const g = lead ? null : d < 3.4 ? G.gold[4] : (Math.floor(a / (Math.PI / 4) + 8) & 1 ? G.gold[3] : G.crimson[2]); p.put(423 + x, Math.round(Y(222)) + y, g ? dim(g, 0.35) : R.slate[0], g || [30, 16, 20]); }
      for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283; p.put(Math.round(423 + Math.cos(a) * 12.4), Math.round(Y(222) + Math.sin(a) * 12.4), R.slate[4], dim(R.gold[2], 0.3)); }
      const box = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.put(x + i, y + j, tone(R.wood, (i === 0 || j === 0 ? 2.4 : i === w - 1 ? 0.6 : 1.2) + (noise((x + i) / 2, (y + j) / 9, 4) - 0.5))); };
      const pipes = (x0, x1, base, tall, short, arch) => { const n = Math.floor((x1 - x0) / 4); for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0.5, t = arch ? 1 - Math.abs(k - 0.5) * 2 : arch === 0 ? k : 1 - k, h = Math.round(short + (tall - short) * t), x = x0 + i * 4; for (let j = 0; j < h; j++) { p.put(x, base - j, R.robe[1]); p.put(x + 1, base - j, R.robe[j > h - 3 ? 4 : 3], [30, 22, 26]); p.put(x + 2, base - j, R.robe[2]); } p.rect(x, base - 7, 3, 2, [12, 12, 20]); p.put(x + 1, base - 5, R.robe[4]); } };
      const cap = (x, y, w) => { for (let i = 0; i < w; i++) { p.put(x + i, y, R.gold[3], dim(R.gold[2], 0.35)); p.put(x + i, y + 1, R.gold[1]); } const m = Math.round(x + w / 2); for (let j = 0; j < 5; j++) for (let i = -j; i <= j; i++) p.put(m + i, y - 5 + j, R.gold[i > 0 ? 3 : 2], dim(R.gold[2], 0.25)); };
      box(c0, f - 34, 98, 34); box(c0 + 33, f - 84, 32, 52); box(c0 + 4, f - 67, 28, 35); box(c0 + 66, f - 67, 28, 35);
      pipes(c0 + 35, c0 + 65, f - 35, 46, 30, 1); pipes(c0 + 6, c0 + 32, f - 35, 30, 17, false); pipes(c0 + 68, c0 + 94, f - 35, 30, 17, 0);
      cap(c0 + 32, f - 85, 34); cap(c0 + 3, f - 68, 30); cap(c0 + 65, f - 68, 30); for (let i = 0; i < 98; i++) p.put(c0 + i, f - 34, R.gold[2], dim(R.gold[1], 0.3));
      for (let k = 0; k < 6; k++) { const x = c0 + 5 + k * 15; p.rect(x, f - 28, 12, 22, R.wood[0]); p.rect(x + 1, f - 27, 10, 20, (i, j) => tone(R.wood, 1.6 + (i === 0 || j === 0 ? 1 : 0))); }
    }
    // the tops of the thick outer walls, with the glass set in them seen edge on
    for (let y = 0; y < H; y++) for (let x = 0; x < 20; x++) for (const s of [0, 1]) { const q = s ? 480 + x : 19 - x, inner = x === 0, v = masonry(y, x + s * 40, 31 + s, 19, 20); p.put(q, y, inner ? R.slate[4] : tone(R.slate, v.m ? 0.4 : 1 + (v.h - 0.5)), inner ? dim(s ? TEAL : LILAC, 0.6) : null); }
    // windows in the thick outer walls: a deep splayed opening, full of the colour of its glass
    for (const w of L.slits) {
      const left = w.x < 500, y = Math.round(Y(w.y)), g = G[w.g];
      for (let i = 0; i < 17; i++) { const half = 11 + Math.floor(i * 0.55), x = left ? 3 + i : 496 - i; for (let j = -half - 1; j <= half + 1; j++) { const e = Math.abs(j) > half, k = i < 2 ? 1 : 0.62 - i * 0.026; p.put(x, y + j, e ? R.slate[4] : dim(g[2], 0.4), e ? dim(g[1], 0.3) : i < 2 ? (Math.abs(j) % 8 === 0 ? dim(g[0], 0.6) : g[3]) : dim(g[Math.abs(j) > half - 3 ? 0 : 1], k)); } }
    }
    // ivy creeping in
    for (let i = 0; i < 330; i++) { const s = i & 1, x = (s ? 478 - Math.pow(r(), 2) * 34 : 22 + Math.pow(r(), 2) * 40), y = Y(170) + r() * (foot - Y(170)); if (hash(x >> 3, y >> 3, 6) > 0.45) { p.put(x, y, P.C.pine[2 + (i % 3)]); p.put(x + 1, y, P.C.pine[1 + (i % 3)]); } }
    for (let i = 0; i < 260; i++) { const s = i & 1, x = s ? 476 + r() * 14 : 10 + r() * 14, y = foot + r() * (FL - foot); if (hash(x >> 2, y >> 3, 9) > 0.5) { p.put(x, y, P.C.pine[1 + (i % 3)]); p.put(x, y + 1, P.C.pine[1]); } }
    // the near wall, and the door open to the golden evening
    for (let y = FL; y < H; y++) for (let x = 0; x < W; x++) {
      const d = y - FL, k = clamp(1.1 - d / 52, 0, 1);
      if (d < 9) { p.put(x, y, tone(R.slate, d === 0 ? 4.4 : d === 8 ? 0.2 : (x + 7) % 26 === 0 ? 0.6 : 2.4 + (noise(x / 9, y / 3, 5) - 0.5)), d === 0 ? dim(TEAL, 0.55) : null); continue; }
      p.put(x, y, dim(stone(x, y, 41, R.slate, -0.4), k * k), null);
    }
    for (let y = FL; y < H; y++) { const d = y - FL, half = 18 + Math.floor(d / 9); for (let x = 250 - half; x < 250 + half; x++) { const step = d % 11, k = clamp(1 - d / 66, 0, 1); p.put(x, y, R.gold[1], dim(mix([255, 190, 98], [196, 88, 52], d / 60), k * (step === 0 ? 1.1 : step > 8 ? 0.55 : 0.82))); } }
    for (const x of [228, 268]) for (let y = FL - 3; y < FL + 12; y++) for (let i = 0; i < 4; i++) p.put(x + i, y, tone(R.slate, y < FL - 1 ? 4.6 : 3 - i * 0.4), (x < 250 ? i > 1 : i < 2) ? dim(R.gold[3], 0.6) : null);
    return p.bake(0, 0);
  }

  // ---------- the light that falls in the room ----------
  // One colour per pixel. Things are seen by this, so it has hard edges where a window throws its shape on the floor.
  function light(L) {
    const im = new ImageData(W, H), d = im.data, roseY = Y(L.rose[1]), foot = Y(430), cross = Y(680), FL = Y(1416);
    // the shape of a two-light window thrown on the floor: x, y its near end; w half width; l length; lean across per unit down
    const thrown = [];
    const cast = (x, y, w, l, lean, c, k = 1) => thrown.push({ x: X(x), y: Y(y), w: w / 2, l: l / 2, lean, c, k });
    const CR = [1, 0.3, 0.34], VI = [0.78, 0.42, 1], MG = [1, 0.4, 0.86], GO = [1, 0.76, 0.36], SK = [0.42, 0.72, 1], PK = [1, 0.52, 0.62];
    cast(92, 470, 52, 240, 0.42, CR, 0.9); cast(858, 480, 46, 230, -0.3, GO, 0.85);                       // the transepts
    cast(80, 800, 40, 130, 0.9, VI, 0.75); cast(70, 1090, 44, 150, 0.9, CR, 0.8); cast(920, 810, 42, 130, -0.8, GO, 0.75); cast(922, 1090, 44, 150, -0.8, PK, 0.7);   // the aisles
    cast(352, 704, 62, 150, 0.95, MG, 0.95); cast(560, 716, 58, 130, 0.9, VI, 0.85);                      // the nave, from the high windows
    cast(330, 880, 66, 190, 0.95, CR, 1); cast(545, 930, 50, 150, 0.9, PK, 0.9);
    cast(350, 1110, 58, 170, 0.95, VI, 0.8); cast(556, 1120, 52, 150, 0.9, CR, 0.85); cast(400, 1290, 60, 120, 0.9, VI, 0.6);
    const shade = new Float32Array(W * H).fill(1);
    for (const [sx, sy, sw, sh, k] of L.feet) { const cx = X(sx), cy = Y(sy), rx = sw / 4, ry = sh / 4; for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const d = Math.hypot((x - cx) / rx, (y - cy) / ry); if (d < 1) shade[y * W + x] = Math.min(shade[y * W + x], d < 0.72 ? k : (1 + k) / 2); } }
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const nave = x >= 142 && x < 358, apse = x >= 150 && x < 350 && y < foot, jag = (hash(x >> 1, y >> 1, 8) - 0.5) * 1.6, blot = noise(x / 13, y / 8, 19);
      let r = nave ? 0.3 : 0.23, g = nave ? 0.3 : 0.25, b = nave ? 0.45 : 0.38;
      if (apse) { r = 0.25; g = 0.33; b = 0.55; }
      if (y < foot) { const up = smooth(8, 118, y); r *= 0.45 + 0.55 * up; g *= 0.45 + 0.55 * up; b *= 0.5 + 0.5 * up; }
      // a violet wash spreading down from the rose
      const rd = Math.hypot((x - 250) / 1.05, (y - roseY) * (y > roseY ? 0.52 : 1)), hal = clamp(1 - (rd - 26) / 84, 0, 1); if (y < foot + 20) { const k = hal * hal * (apse ? 0.62 : 0.2); r += 0.62 * k; g += 0.2 * k; b += 0.72 * k; }
      // round the crimson windows
      if (y < foot) for (const [wx, wy, c, q] of [[55, Y(20), CR, 0.5], [114, Y(20), CR, 0.5], [386, Y(20), CR, 0.5], [445, Y(20), PK, 0.5], [55, Y(320), CR, 0.55], [423, Y(222), GO, 0.6]]) { const k = clamp(1 - Math.hypot(x - wx, (y - wy) * 0.6) / 46, 0, 1); if (k > 0) { r += c[0] * k * k * q; g += c[1] * k * k * q; b += c[2] * k * k * q; } }
      if (y >= foot - 16) {
        for (const T of thrown) {
          const t = (y + jag * 0.5 - T.y) / T.l; if (t < 0 || t > 1) continue;
          const s = (x + jag * 0.6 - T.x - T.lean * (y - T.y)) / T.w; if (Math.abs(s) > 1) continue;
          if (Math.abs(s) < 0.07 || (t > 0.32 && t < 0.35) || (t > 0.62 && t < 0.65)) continue;             // bars of the window
          const h = Math.abs(Math.abs(s) - 0.53) / 0.46; if (t > 0.8 && h > Math.sqrt(1 - Math.pow((t - 0.8) / 0.2, 2))) continue;   // pointed heads
          const k = T.k * (0.82 + blot * 0.3); r = Math.max(r, T.c[0] * k); g = Math.max(g, T.c[1] * k * 0.92); b = Math.max(b, T.c[2] * k);
        }
        // the rose itself, thrown on the floor of the crossing
        const u = (x - X(L.pool[0]) + jag * 0.4) / X(L.pool[2]), v = (y - Y(L.pool[1]) + jag * 0.3) / (L.pool[3] / 2), q = Math.hypot(u, v);
        if (q < 1.06) { const c = q < 1 ? roseGlass(u, v) : null; if (c) { r = c[0] / 255 * 1.05; g = c[1] / 255 * 1.02; b = c[2] / 255 * 1.05; } else { r = 0.36; g = 0.25; b = 0.5; } }
        // evening light at the door
        const dk = clamp(1 - Math.hypot((x - 250) / 1.5, (y - FL)) / 46, 0, 1); r += dk * 0.8; g += dk * 0.46; b += dk * 0.16;
      }
      const sh = shade[y * W + x]; d[i] = clamp(r, 0, 1) * sh * 255; d[i + 1] = clamp(g, 0, 1) * sh * 255; d[i + 2] = clamp(b, 0, 1) * sh * 255; d[i + 3] = 255;
    }
    const c = canvas(W, H); c.getContext('2d').putImageData(im, 0, 0); return c;
  }
  // a shaft of light through the air, flat and hard-edged. From (x0..x0+w, y0) down to the same width at (x1, y1)
  function shaft(x0, y0, x1, y1, w, c0, c1, a0, a1) {
    const ax = Math.round(X(Math.min(x0, x1))), ay = Math.round(Y(y0)), cw = Math.ceil(X(Math.abs(x1 - x0) + w)), ch = Math.round(Y(y1)) - ay, c = canvas(cw, ch), g = c.getContext('2d'), im = g.createImageData(cw, ch), d = im.data;
    for (let y = 0; y < ch; y++) {
      const t = y / ch, l = Math.round(X(x0 + (x1 - x0) * t)) - ax, rr = l + Math.round(X(w)), st = Math.floor(t * 14) / 14, a = (a0 + (a1 - a0) * st) * (t > 0.86 ? 1 - (t - 0.86) / 0.14 : 1), col = mix(c0, c1, st);
      for (let x = Math.max(0, l, 20 - ax); x < Math.min(cw, rr); x++) { const k = (y * cw + x) * 4, band = x - l > (rr - l) * 0.7 ? 0.72 : 1; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = a * band * 255; }
    }
    g.putImageData(im, 0, 0);
    return { c, x: ax, y: ay };
  }

  // ---------- things that stand in the room ----------
  function column(o) {                       // o: r, H, pier, left (which row it's in), banner
    const r = Math.round(o.r / 2) + (o.pier ? 2 : 1), h = Math.round(o.H / 2), w = r * 2 + 16, p = new Pair(w, h + 24), cx = Math.floor(w / 2), base = h + 18;
    const eL = o.left ? dim(PINK, 0.55) : dim(LILAC, 1.1), eR = o.left ? [104, 62, 146] : [40, 78, 104];   // the nave side catches the violet
    const band = (x, r) => { const l = x + r, q = r - 1 - x; return l < 2 ? dim(eL, l ? 0.6 : 1) : q < 5 ? dim(eR, [1.05, 0.9, 0.5, 0.42, 0.18][q]) : null; };
    for (let y = base - h; y < base - 8; y++) for (let x = -r; x < r; x++) {
      const u = (x + 0.5) / r; let k;
      if (o.pier) { const q = Math.abs(((u + 1) * 1.5) % 1 - 0.5) * 2; k = 1.2 + (1 - q * q) * 2.2 - Math.abs(u) * 0.4; } else { const m = masonry(x + 40, y, 50 + o.seed, 13, 15); k = (m.m ? 1.1 : 1.9) + Math.cos(u * 1.35) * 1.5 + (m.h - 0.5) * 0.8; }
      k += (noise((x + 30) / 4, y / 6, o.seed) - 0.5) * 1.1;
      const warm = !o.pier && hash(x + 60 >> 3, y >> 3, o.seed) > 0.95;
      p.put(cx + x, y, tone(warm ? R.warm : R.col, k), band(x, r));
    }
    const slab = (y, half, hh, k) => { for (let j = 0; j < hh; j++) for (let x = -half; x < half; x++) p.put(cx + x, y + j, tone(R.col, k + (j === 0 ? 1.6 : j === hh - 1 ? -1.4 : 0) + (hash(x >> 2, y, 4) - 0.5) * 0.6), band(x, half) || (j === 0 ? dim(TEAL, 0.7) : null)); };
    slab(base - 9, r + 1, 3, 2); slab(base - 6, r + 3, 6, 1.8);                              // base
    slab(base - h - 2, r + 1, 3, 2.6); slab(base - h - 5, r + 3, 3, 2); slab(base - h - 9, r + 5, 4, 2.8);  // capital
    for (let x = -r - 2; x < r + 2; x += 4) p.rect(cx + x, base - h + 1, 2, 3, R.col[4]);
    if (o.banner) {
      const B = o.banner === 'red' ? R.red : ramp('#1a1744', '#2a2768', '#3d3c8e', '#5a5cb2', '#8488d2'), bw = r + 3, t = base - h + 13, b = t + 60;
      for (let y = t; y < b; y++) for (let x = -bw; x < bw; x++) { const hem = b - 1 - (Math.floor((x + bw) / 4) % 2 ? 0 : 5) - (Math.abs(x) < 3 ? -2 : 0); if (y > hem) continue; const f = Math.sin((x + bw) / 3.4 + y / 24) * 0.7; p.put(cx + x, y, tone(B, 1.9 + f + (y < t + 2 ? -1 : 0)), x < -bw + 1 ? dim(eL, 0.7) : x > bw - 2 ? dim(eR, 0.7) : null); }
      for (let x = -bw - 1; x <= bw; x++) p.put(cx + x, t, R.gold[3], dim(R.gold[2], 0.3));
      const my = t + 22; for (let a = 0; a < 40; a++) { const q = a / 40 * 6.283; p.put(Math.round(cx - 0.5 + Math.cos(q) * 5), Math.round(my + Math.sin(q) * 5), R.gold[3], dim(R.gold[3], 0.22)); } for (let a = 0; a < 8; a++) { const q = a / 8 * 6.283; for (const d of [7, 8]) p.put(Math.round(cx - 0.5 + Math.cos(q) * d), Math.round(my + Math.sin(q) * d), R.gold[4], dim(R.gold[3], 0.22)); }
    }
    for (let i = 0; i < 26; i++) { const x = cx - r + hash(i, 1, o.seed) * r * 2, y = base - 12 - Math.pow(hash(i, 2, o.seed), 1.6) * h * 0.5; if (p.b.has(x | 0, y | 0)) { p.put(x, y, P.C.pine[2 + i % 2]); p.put(x + 1, y + 1, P.C.pine[1]); } }
    return p.bake(cx, base);
  }
  // an arch from one column to the one across from it. Anchored at the left column's foot.
  function arch(o) {                         // o: span, rise, th, H (height of the columns), big
    const s = o.span / 2, rise = o.rise / 2, th = o.th / 2 + 1, m = Math.ceil(th) + 3, w = Math.ceil(s) + m * 2, h = Math.ceil(rise) + m * 2, p = new Pair(w, h), base = h - m, mid = w / 2, dd = (rise * rise - s * s / 4) / s, RR = s / 2 + dd;
    for (let y = 0; y < base; y++) for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - mid), up = base - y, q = (Math.hypot(dx + dd, up) - RR) / (th / 2); if (Math.abs(q) > 1.25) continue;
      const a = Math.atan2(up, dx + dd) * RR, joint = Math.abs(a % 11) < 1 && q > -0.55, left = x < mid;
      let k = q < -0.6 ? 0.8 : q < -0.35 ? 4 : q > 1 ? 0.5 : 2.4 + (hash(Math.floor(a / 11), left ? 1 : 2, 7) - 0.5) * 1.5 + (noise(x / 4, y / 4, 6) - 0.5);
      if (joint) k = 1;
      p.put(x, y, tone(R.slate, k), q < -0.35 && q > -0.62 ? (left ? dim(TEAL, 0.8) : dim(LILAC, 0.9)) : q > 0.95 ? dim(TEAL, 0.35) : null);
    }
    const ky = Math.round(base - rise - th / 2 - 2); for (let j = 0; j < th + 5; j++) for (let i = -4 + (j > th ? 1 : 0); i < 4 - (j > th ? 1 : 0); i++) p.put(mid + i, ky + j, tone(R.col, i < 0 ? 3.6 : 2.4), i < -2 ? dim(TEAL, 0.9) : i > 1 ? dim(LILAC, 0.7) : dim(TEAL, 0.25)); if (o.big) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 3) p.put(mid + i, ky + th / 2 + 2 + j, tone(R.gold, 3.4 - i * 0.4), dim(R.gold[2], 0.4));
    return Object.assign(p.bake(m, base + Math.round((o.H + 20) / 2)), { arch: 1 });
  }
  // a pew, in two parts: the seat (behind whoever sits there) and the back (in front of them)
  function pew(len, seed, inner) {           // inner: -1 if the aisle is on its left end, 1 on its right
    const n = Math.round(len / 2), w = n + 14, seat = new Pair(w, 22), back = new Pair(w, 34), x0 = 7;
    for (let y = 0; y < 6; y++) for (let x = 0; x < n; x++) seat.put(x0 + x, 8 + y, tone(R.wood, y === 0 ? 3.6 : 2.2 - y * 0.2 + (noise(x / 9, y / 2, seed) - 0.5) * 1.4), y === 0 ? [26, 12, 30] : null);
    for (let y = 0; y < 13; y++) for (let x = 0; x < n; x++) {
      const q = (x + 4) % 16, panel = q > 2 && q < 14 && y > 3 && y < 10; let k = y === 0 ? 4.4 : y < 3 ? 3 : y === 12 ? 0.4 : panel ? (y === 4 || q === 3 ? 0.4 : y === 9 || q === 13 ? 2.2 : 1.1) : 1.8;
      back.put(x0 + x, 12 + y, tone(R.wood, k + (noise(x / 11, y / 1.6, seed + 2) - 0.5) * 1.1), y === 0 ? [44, 18, 44] : null);
    }
    for (const s of [-1, 1]) { const ex = s < 0 ? x0 - 3 : x0 + n - 2, lit = s === inner; for (let y = 0; y < 21; y++) for (let x = 0; x < 5; x++) { if (y < 1 && (x === 0 || x === 4)) continue; back.put(ex + x, 5 + y, tone(R.wood, y < 2 ? 4 : x === 0 ? 2.8 : x === 4 ? 0.8 : 1.6), lit && (s < 0 ? x < 2 : x > 2) ? dim(PINK, 0.85) : y < 2 ? [40, 16, 40] : null); } back.rect(ex + 1, 7, 3, 3, R.wood[0]); back.put(ex + 2, 8, R.gold[2], dim(R.gold[2], 0.2)); }
    for (let x = -2; x < n + 2; x++) back.put(x0 + x, 25, [14, 8, 16]);
    return { seat: seat.bake(x0, 17), back: back.bake(x0, 18) };
  }
  function brokenPew(len, seed) {
    const n = Math.round(len / 2), p = new Pair(n + 20, 44);
    const plank = (cx, cy, l, a) => { const ca = Math.cos(a), sa = Math.sin(a); for (let y = -14; y < 16; y++) for (let x = -l; x < l; x++) { const u = x * ca + y * sa, v = -x * sa + y * ca, frag = hash(Math.round(v), 1, seed) * 4; if (Math.abs(u) > l * 0.92 - frag || v < -5 || v > 5) continue; p.put(cx + x, cy + y, tone(R.wood, v < -3.6 ? 4 : v > 3.6 ? 0.3 : 1.6 + (noise(u / 6, v, seed) - 0.5) * 1.6), v < -3.6 ? [36, 16, 38] : null); } };
    plank(8 + n * 0.28, 26, n * 0.31, -0.08); plank(8 + n * 0.76, 24, n * 0.23, 0.34);
    return p.outline([16, 9, 18]).bake(10, 24);
  }
  // the high altar: carved stone, a pale cloth, a golden shrine and a tall cross
  function altar(wid) {
    const n = Math.round(wid / 2), w = n + 20, p = new Pair(w, 84), cx = w / 2, base = 78;
    for (let y = 0; y < 17; y++) for (let x = 0; x < n; x++) { const q = (x + 5) % 10, niche = y > 4 && y < 15 && q > 1 && q < 8; p.put(10 + x, base - 17 + y, niche ? tone(R.red, y === 5 ? 0.4 : 1.4 + (q % 3 === 0 ? -0.8 : 0)) : tone(R.robe, y < 2 ? 3.4 : y > 15 ? 0.6 : 2.2 + (noise(x / 3, y / 3, 3) - 0.5))); }
    for (let y = 0; y < 8; y++) for (let x = -2; x < n + 2; x++) p.put(10 + x, base - 25 + y, tone(R.robe, y === 0 ? 4 : y < 5 ? 3.4 : 1.6), y === 0 ? [44, 40, 76] : y < 5 ? [18, 18, 36] : null);
    for (let y = 0; y < 19; y++) for (let x = -17; x < 17; x++) { if (y > 16 && (x + 40) % 4 < 2) continue; p.put(cx + x, base - 25 + y, y === 7 || (Math.abs(x + 0.5) < 1.5 && y > 8 && y < 16) || (y === 11 && Math.abs(x) < 4) ? R.gold[3] : tone(R.robe, y < 6 ? 4 : 3 + Math.sin(x / 2.6) * 0.6), y === 7 ? dim(R.gold[2], 0.3) : y < 6 ? [40, 34, 62] : [16, 12, 28]); }
    // the shrine: this is what opens when the candles are lit
    p.rect(cx - 7, base - 27, 14, 7, (i, j) => tone(R.gold, j === 3 ? 1 : i < 4 ? 2 : i < 10 ? 3.6 : 1.8), dim(R.gold[2], 0.35));
    for (let j = 0; j < 4; j++) for (let i = -8 + j * 2; i < 8 - j * 2; i++) p.put(cx + i, base - 28 - j, tone(R.gold, i > 0 ? 3.6 : 2.4), dim(R.gold[3], 0.35));
    // the cross
    const gold = (x, y, ww, h) => p.rect(cx + x, base - y, ww, h, (i, j) => tone(R.gold, i === 0 || j === 0 ? 4.4 : 3), dim(R.gold[3], 0.62));
    gold(-3, 34, 6, 3); gold(-1, 58, 3, 25); gold(-7, 51, 15, 3); p.rect(cx - 2, base - 60, 5, 2, R.gold[4], dim(R.gold[4], 0.6)); for (const x of [-8, 8]) p.rect(cx + x, base - 52, 1, 5, R.gold[4], dim(R.gold[4], 0.6)); p.put(cx, base - 50, R.red[4], [255, 90, 100]);
    p.rect(8, base, n + 4, 2, [16, 12, 26]);
    return p.bake(cx, base);
  }

  // the little altar in the side chapel, with a jar of flowers
  function sideAltar(wid) {
    const n = Math.round(wid / 2), w = n + 16, p = new Pair(w, 40), cx = w / 2, b = 36;
    for (let y = 0; y < 14; y++) for (let x = 0; x < n; x++) { const q = (x + 2) % 13, dx = q - 6, open = inArch(dx, 12 - y, 9, 11); p.put(8 + x, b - 14 + y, open ? tone(R.blue, 0.6) : tone(R.col, y > 12 ? 0.6 : 2.2 + (noise(x / 3, y / 3, 8) - 0.5) + (x === 0 ? 1 : x === n - 1 ? -1 : 0))); }
    for (let y = 0; y < 7; y++) for (let x = -2; x < n + 2; x++) p.put(8 + x, b - 20 + y, tone(R.robe, y === 0 ? 3.6 : y < 5 ? 2.6 : 0.8), y === 0 ? dim(PINK, 0.35) : null);
    for (let y = 0; y < 15; y++) for (let x = -10; x < 10; x++) { if (y > 12 && (x + 20) % 4 < 2) continue; p.put(cx + x, b - 20 + y, y === 9 ? hex('#5a6fc0') : tone(R.robe, y === 0 ? 4 : 3 + Math.sin(x / 1.9) * 0.6)); }
    p.rect(cx - 2, b - 25, 5, 5, (i, j) => tone(R.blue, i < 2 ? 5 : 3.4));
    for (const [x, y, c] of [[-4, -29, '#f3efe4'], [-1, -32, '#f59ab4'], [2, -30, '#f3efe4'], [5, -28, '#f2d16b'], [0, -28, '#e8354a']]) { p.put(cx + x, b + y + 2, P.C.pine[3]); p.put(cx + x, b + y + 1, P.C.pine[4]); p.rect(cx + x, b + y - 1, 2, 2, hex(c)); }
    return p.outline([18, 14, 28]).bake(cx, b);
  }
  // a stone font, still holding water
  function font() {
    const p = new Pair(40, 40), cx = 20, b = 35;
    const row = (y, half, k, e) => { for (let x = -half; x < half; x++) p.put(cx + x, b - y, tone(R.col, k - x / half * 1.1 + (hash(x >> 1, y, 5) - 0.5) * 0.5), x < -half + 2 ? dim(PINK, 0.5) : e); };
    row(0, 12, 0.6); row(1, 12, 2.2); row(2, 12, 3.6); row(3, 9, 1.6); row(4, 9, 3.4); for (let y = 5; y < 15; y++) row(y, y < 7 ? 5 : 4, 2.3); for (let y = 15; y < 22; y++) row(y, 5 + Math.round((y - 15) * 1.4), 2 + (y - 15) * 0.12); row(22, 15, 1.2); row(23, 15, 3);
    p.b.ell(cx - 0.5, b - 26, 15, 4, (u, v) => tone(R.col, v < 0 ? 4.4 : 3.4)); p.b.ell(cx - 0.5, b - 26, 12, 2.6, (u, v) => v < -0.2 ? [30, 40, 70] : [52, 74, 120]);
    for (const [x, y, w] of [[-7, -27, 6], [2, -26, 5], [-3, -25, 4]]) p.rect(cx + x, b + y, w, 1, [140, 160, 220], [58, 52, 96]);
    return p.outline([18, 14, 28]).bake(cx, b);
  }
  // the confessional: three pointed bays, curtains either side, the middle door shut
  function confessional(wid) {
    const n = Math.round(wid / 2), w = n + 12, p = new Pair(w, 74), x0 = 6, b = 70, hh = 50;
    for (let y = 0; y < hh; y++) for (let x = 0; x < n; x++) p.put(x0 + x, b - y, tone(R.wood, (x % 19 < 2 || y > hh - 4 ? 2.4 : 1.2) + (noise(x / 2.4, y / 9, 3) - 0.5) - (y < 3 ? 0.8 : 0)), x < 2 ? dim(LILAC, 0.7) : x > n - 2 ? dim(PINK, 0.4) : null);
    for (let i = 0; i < 3; i++) {
      const cx = x0 + 9 + i * 19;
      for (let up = 1; up < 42; up++) for (let dx = -8; dx <= 8; dx++) {
        if (!inArch(dx, up, 14, 38)) { if (inArch(dx, up, 16, 40)) p.put(cx + dx, b - up, R.wood[4], dim(LILAC, 0.25)); continue; }
        p.put(cx + dx, b - up, i === 1 ? (Math.abs(dx) < 4 && up > 20 && up < 29 ? ((dx + up) & 1 ? R.wood[0] : R.gold[1]) : tone(R.wood, dx === 0 ? 0.6 : dx % 3 === 0 ? 1.6 : 2.6)) : up < 5 ? R.wood[0] : tone(R.red, 1.2 + Math.sin(dx * 1.7 + (i ? 1 : 0)) * 1.1 + (up > 30 ? -0.8 : 0)));
      }
      for (let j = 0; j < 9; j++) for (let k = -9 + j; k <= 9 - j; k++) p.put(cx + k, b - hh - j, tone(R.wood, Math.abs(k) > 8 - j ? 4 : 1.6), Math.abs(k) > 8 - j ? dim(LILAC, k > 0 ? 0.5 : 0.2) : null);
      p.rect(cx, b - hh - 12, 1, 4, R.gold[3], dim(R.gold[2], 0.4));
    }
    return p.outline([16, 9, 18]).bake(w / 2, b);
  }
  // a heap of fallen stone
  function heap(rad, n, seed) {
    const r = rng(seed), w = Math.round(rad * 1.5) + 24, p = new Pair(w, 36), bl = [];
    for (let i = 0; i < n; i++) bl.push([w / 2 + (r() - 0.5) * rad * 1.15, 28 + (r() - 0.5) * rad * 0.4 - (i > n * 0.6 ? 4 : 0), 5 + Math.floor(r() * 6), 4 + Math.floor(r() * 4), r()]);
    bl.sort((a, b) => a[1] - b[1]);
    for (const [x, y, bw, bh, k] of bl) { const u = Math.round(x - bw / 2), v = Math.round(y - bh); p.rect(u - 1, v + 1, bw + 2, bh, [22, 20, 32]); p.rect(u, v, bw, bh, (i, j) => tone(k > 0.86 ? R.warm : R.col, (j < 2 ? 3.6 : j === bh - 1 ? 0.8 : 2) - i / bw + k * 0.6)); for (let i = 0; i < bw; i++) p.glow(u + i, v, dim(LILAC, 0.3)); }
    return p.bake(w / 2, 28);
  }

  return { Pair, tone, dim, EXT, sideAltar, font, confessional, heap, W, H, R, G, X, Y, room, light, shaft, column, arch, pew, brokenPew, altar, roseGlass };
})();
