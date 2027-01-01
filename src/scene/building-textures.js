// Building realism pass: procedural texture sets for the merged building meshes
// plus a merged street-prop layer. Plain ES module, THREE is passed in, no assets.
// Draw-call budget: 5 colour-pass meshes + 3 shadow casters = 8 maximum.

const S = 512, M = 511, PI = Math.PI;
const FONT = 'Hiragino Mincho ProN, Yu Mincho, Noto Serif CJK JP, Noto Serif JP, serif';
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
const num = (...a) => a.find((v) => typeof v === 'number' && isFinite(v));

function rng(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable fractal value noise, stretched to 0..1. nx != ny gives directional grain.
function noise(rnd, nx, ny, oct) {
  const out = new Float32Array(S * S);
  let amp = 0.5;
  for (let o = 0; o < oct; o++, nx *= 2, ny *= 2, amp *= 0.5) {
    const g = new Float32Array(nx * ny);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < S; y++) {
      const fy = (y * ny) / S, y0 = Math.floor(fy), a = (y0 % ny) * nx, b = ((y0 + 1) % ny) * nx;
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < S; x++) {
        const fx = (x * nx) / S, xf = Math.floor(fx), x0 = xf % nx, x1 = (x0 + 1) % nx;
        let tx = fx - xf; tx = tx * tx * (3 - 2 * tx);
        const p = g[a + x0] + (g[a + x1] - g[a + x0]) * tx;
        const q = g[b + x0] + (g[b + x1] - g[b + x0]) * tx;
        out[y * S + x] += amp * (p + (q - p) * ty);
      }
    }
  }
  let lo = 9, hi = -9;
  for (let i = 0; i < out.length; i++) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  const k = 1 / (hi - lo || 1);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) * k;
  return out;
}
const sp = (N, x, y) => N[((y & M) << 9) | (x & M)];

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Runs one drawing function and writes colour and height together.
function bake(size, fn) {
  const st = S / size, c = canvas(size), b = canvas(size);
  const cx = c.getContext('2d'), bx = b.getContext('2d');
  const I = cx.createImageData(size, size), J = bx.createImageData(size, size), o = [0, 0, 0, 0];
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    fn(x * st, y * st, o);
    I.data[i] = o[0] * 255; I.data[i + 1] = o[1] * 255; I.data[i + 2] = o[2] * 255; I.data[i + 3] = 255;
    J.data[i] = J.data[i + 1] = J.data[i + 2] = o[3] * 255; J.data[i + 3] = 255;
  }
  cx.putImageData(I, 0, 0); bx.putImageData(J, 0, 0);
  return { c, b, cx, bx };
}

// Wandering hairlines drawn on both colour and bump, wrapped at the tile edges.
function cracks(t, rnd, n, steps, alpha) {
  for (let i = 0; i < n; i++) {
    let x = rnd() * S, y = rnd() * S, d = rnd() * PI * 2;
    const pts = [[x, y]], len = steps * (0.5 + rnd());
    for (let k = 0; k < len; k++) {
      d += (rnd() - 0.5) * 1.1; x += Math.cos(d) * 6; y += Math.sin(d) * 6; pts.push([x, y]);
    }
    for (const [g, col] of [[t.cx, 'rgba(72,60,50,' + alpha + ')'], [t.bx, 'rgba(0,0,0,0.55)']]) {
      g.strokeStyle = col; g.lineWidth = 0.7 + rnd() * 0.5;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        g.beginPath();
        pts.forEach((p, k) => (k ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy)));
        g.stroke();
      }
    }
  }
}

function makeSurfaces(rnd) {
  const A = noise(rnd, 4, 4, 6), F = noise(rnd, 128, 128, 2), V = noise(rnd, 80, 2, 3);
  const G = noise(rnd, 32, 3, 4), H = noise(rnd, 256, 8, 1);

  // Plaster, 4 m tile: float marks, repaired patches, rain streaks, warm/cool drift
  const plaster = bake(S, (x, y, o) => {
    const a = sp(A, x, y), b = sp(A, x + 211, y + 97), f = sp(F, x, y);
    const s = sm(0.55, 0.95, sp(V, x, y)) * sm(0.3, 0.7, b), t = (a - 0.5) * 0.14;
    const patch = sm(0.72, 0.77, sp(A, x + 60, y + 333)) * 0.045;
    const l = 0.94 + (f - 0.5) * 0.09 - (1 - b) * 0.09 - s * 0.17 - patch;
    o[0] = l + t * 0.5; o[1] = l - 0.01; o[2] = l - 0.035 - t * 0.6;
    o[3] = 0.55 + (f - 0.5) * 0.45 + (a - 0.5) * 0.3 - patch * 3;
  });
  cracks(plaster, rnd, 7, 26, 0.3);

  // Wood, 2 m tile: eight 25 cm boards, grain along V
  const boards = Array.from({ length: 8 }, () => ({
    t: (rnd() - 0.5) * 0.17, ox: (rnd() * S) | 0, oy: (rnd() * S) | 0,
    kx: 14 + rnd() * 36, ky: (rnd() * S) | 0, k: rnd() > 0.35, j: (rnd() * S) | 0
  }));
  const wood = bake(S, (x, y, o) => {
    const P = boards[x >> 6], u = x & 63, e = Math.min(u, 63 - u);
    const dx = u - P.kx, dy = ((y - P.ky + 768) & M) - 256, r2 = dx * dx + dy * dy * 0.14;
    const k = P.k ? Math.exp(-r2 / 90) : 0, core = P.k ? Math.exp(-r2 / 14) : 0;
    const g = sp(G, x + P.ox, y + P.oy), h = sp(H, x + P.oy, y + P.ox);
    const ring = 0.5 + 0.5 * Math.sin((u + g * 48 + k * 24) * 0.6);
    const w = sm(0.45, 0.85, sp(A, x + P.oy, y + P.ox));
    const jy = ((y - P.j + 768) & M) - 256, joint = sm(0.5, 2.5, Math.abs(jy));
    const seam = sm(0, 3.5, e) * joint;
    const nx = Math.min(Math.abs(u - 13), Math.abs(u - 50)), ny = Math.abs(Math.abs(jy) - 10);
    const nail = nx * nx + ny * ny < 5 ? 0.45 : 1;
    let l = 0.9 + P.t - ring * ring * 0.2 - (h - 0.5) * 0.2 - (g - 0.5) * 0.14 - core * 0.45;
    l *= mix(0.25, 1, seam) * nail;
    o[0] = mix(l, l * 0.94, w); o[1] = mix(l * 0.93, l * 0.94, w); o[2] = mix(l * 0.84, l * 0.92, w);
    o[3] = (0.85 - ring * 0.22 - h * 0.25 - core * 0.2) * mix(0.15, 1, seam) * nail;
  });

  // Roof, 2 m tile: 8x8 S-profile clay tiles with a curved lower lip
  const tone = Array.from({ length: 64 }, () => [(rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.05]);
  const roof = bake(S, (x, y, o) => {
    const u = (x & 63) / 64, yy = (y + Math.round(6 * Math.sin(u * PI * 2)) + S) & M;
    const v = (yy & 63) / 64, T = tone[(yy >> 6) * 8 + (x >> 6)];
    const p = u < 0.68 ? 0.36 - 0.26 * Math.sin((PI * u) / 0.68) : 0.36 + 0.5 * Math.sin((PI * (u - 0.68)) / 0.32);
    const f = sp(F, x, y), a = sp(A, x, y), under = 1 - sm(0, 0.16, v), lip = sm(0.88, 0.95, v);
    const side = 1 - sm(0, 0.05, Math.min(u, 1 - u));
    let l = 0.79 + T[0] + (p - 0.36) * 0.3 + (f - 0.5) * 0.14 + (a - 0.5) * 0.12 + lip * 0.1;
    l *= (1 - under * 0.6) * (1 - side * 0.32);
    const moss = sm(0.58, 0.8, sp(A, x + 300, y + 120) * 0.7 + f * 0.3) * (0.35 + 0.65 * (1 - sm(0.2, 0.6, p))) * 0.75;
    o[0] = mix(l + T[1], 0.43 + f * 0.16, moss); o[1] = mix(l, 0.48 + f * 0.16, moss);
    o[2] = mix(l - T[1] + 0.015, 0.29 + f * 0.1, moss);
    o[3] = clamp(p * 0.68 + v * 0.26 + (f - 0.5) * 0.06 + moss * 0.06) * (1 - side * 0.25);
  });

  // Paint, 2 m tile: brush lines, chips with a raised rim, chalky fading
  const paint = bake(S, (x, y, o) => {
    const a = sp(A, x + 77, y + 19), f = sp(F, x, y), h = sp(H, x, y);
    const c = sp(A, x + 130, y + 40) * 0.75 + f * 0.25, chip = sm(0.79, 0.81, c), rim = sm(0.75, 0.79, c) - chip;
    const run = sm(0.68, 1, sp(V, x + 40, y)) * 0.12;
    const l = 0.93 + (h - 0.5) * 0.11 + (a - 0.5) * 0.1 + rim * 0.05 - run;
    o[0] = mix(l, 0.5 + f * 0.12, chip); o[1] = mix(l - run * 0.25, 0.37 + f * 0.1, chip); o[2] = mix(l - 0.01 - run * 0.5, 0.28, chip);
    o[3] = 0.65 + (h - 0.5) * 0.4 + rim * 0.15 - chip * 0.35;
  });
  cracks(paint, rnd, 5, 7, 0.22);

  // Stone / cast concrete, 1.5 m tile
  const stone = bake(256, (x, y, o) => {
    const f = sp(F, x, y), g = sp(F, x + 91, y + 203), a = sp(A, x, y);
    const l = 0.84 + (f - 0.5) * 0.3 + (g > 0.8 ? -0.14 : 0) + (a - 0.5) * 0.2;
    const li = sm(0.62, 0.72, sp(A, x + 400, y + 50) * 0.8 + g * 0.2) * 0.6;
    o[0] = mix(l, 0.67, li); o[1] = mix(l - 0.01, 0.7, li); o[2] = mix(l - 0.04, 0.53, li);
    o[3] = 0.5 + (f - 0.5) * 0.6 + (a - 0.5) * 0.3;
  });

  // Washi behind a timber lattice, 1 m tile, drives window glow too
  const paper = bake(256, (x, y, o) => {
    const u = ((x * 3) / S) % 1, v = ((y * 4) / S) % 1;
    const e = Math.min(Math.min(u, 1 - u) * 171, Math.min(v, 1 - v) * 128);
    const f = sp(F, x, y), a = sp(A, x, y), bar = 1 - sm(5, 7, e), sh = mix(0.8, 1, sm(6, 40, e));
    const l = (0.97 - (a - 0.5) * 0.16 - f * 0.08) * sh;
    o[0] = mix(l, 0.25 + f * 0.06, bar); o[1] = mix(l * 0.95, 0.16, bar); o[2] = mix(l * 0.85, 0.1, bar);
    o[3] = mix(0.4 + f * 0.08, 0.85, bar);
  });
  return { plaster, wood, roof, paint, stone, paper, A, F };
}

// Pixel rectangles in the 512 prop atlas
const R = {
  noren: [[0, 0, 192, 112], [0, 112, 192, 112], [0, 224, 192, 112]], vend: [192, 0, 128, 232],
  ac: [320, 0, 192, 128], paper: [320, 128, 128, 128], menu: [[320, 256, 96, 128], [416, 256, 96, 128]],
  mail: [448, 128, 64, 64], meter: [448, 192, 64, 64], name: [[192, 240, 64, 96], [256, 240, 64, 96]],
  lamp: [0, 336, 128, 176], fruit: [192, 384, 128, 128], plate: [128, 400, 64, 112], haz: [320, 384, 192, 64]
};

function makeAtlas(rnd, sf) {
  const c = canvas(S), e = canvas(S), g = c.getContext('2d'), eg = e.getContext('2d');
  g.fillStyle = '#999'; g.fillRect(0, 0, S, S);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  const reg = (q, r, fn) => {
    q.save(); q.beginPath(); q.rect(r[0], r[1], r[2], r[3]); q.clip(); q.translate(r[0], r[1]);
    q.textAlign = 'center'; q.textBaseline = 'middle'; fn(q, r[2], r[3]); q.restore();
  };
  const rc = (q, col, x, y, w, h) => { q.fillStyle = col; q.fillRect(x, y, w, h); };
  const disc = (q, col, x, y, r) => { q.fillStyle = col; q.beginPath(); q.arc(x, y, r, 0, PI * 2); q.fill(); };
  const tx = (q, s, x, y, px, col, w) => { q.fillStyle = col; q.font = 'bold ' + px + 'px ' + FONT; q.fillText(s, x, y, w); };

  // Noren cloth: woven threads, sun fade, one dyed character per panel
  [['#27395c', '珈琲店'], ['#8b3427', '石窯焼'], ['#344c42', 'お食事']].forEach(([col, s], i) => reg(g, R.noren[i], (q, w, h) => {
    rc(q, col, 0, 0, w, h);
    for (let x = 0; x < w; x += 2) rc(q, 'rgba(255,245,225,' + (0.03 + rnd() * 0.07) + ')', x, 0, 1, h);
    for (let y = 0; y < h; y += 2) rc(q, 'rgba(0,0,0,' + (0.04 + rnd() * 0.1) + ')', 0, y, w, 1);
    const gr = q.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,235,205,0.16)');
    rc(q, gr, 0, 0, w, h);
    for (let k = 0; k < 3; k++) tx(q, s[k], 32 + k * 64, 60, 44, 'rgba(238,230,212,0.9)');
    rc(q, 'rgba(238,230,212,0.5)', 0, h - 9, w, 1.5);
  }));

  // Vending machine: lit display also goes to the emissive atlas
  const cans = [];
  for (let i = 0; i < 24; i++) cans.push(['#b93a30', '#2f5d8c', '#e6dfcf', '#3f7650', '#c98e2f', '#4a3327'][(rnd() * 6) | 0]);
  const display = (q) => {
    rc(q, '#e4edf0', 9, 12, 110, 126);
    for (let r = 0; r < 3; r++) {
      const y = 16 + r * 42;
      for (let k = 0; k < 8; k++) {
        const x = 13 + k * 13, top = r === 2 ? 5 : 0;
        rc(q, cans[r * 8 + k], x, y + top, 9, 27 - top);
        rc(q, 'rgba(255,255,255,0.45)', x + 1.5, y + top, 2, 27 - top); rc(q, 'rgba(0,0,0,0.3)', x + 7, y + top, 2, 27 - top);
        rc(q, '#f4efdf', x + 1, y + 12, 7, 6);
        rc(q, k % 3 ? '#4f8fd0' : '#d0574a', x, y + 33, 9, 4);
      }
      rc(q, '#7b8589', 9, y + 28, 110, 3);
    }
  };
  reg(g, R.vend, (q, w, h) => {
    rc(q, '#d8d4c8', 0, 0, w, h); rc(q, '#39332f', 6, 9, 116, 132); display(q);
    rc(q, '#b6b4aa', 82, 148, 36, 40); rc(q, '#222', 88, 154, 24, 8); rc(q, '#555', 97, 168, 3, 12); disc(q, '#8f8f88', 109, 174, 4);
    tx(q, 'おいしい水', 42, 166, 15, '#31557a', 66);
    rc(q, '#4b4b49', 14, 196, 86, 25); rc(q, '#232323', 18, 200, 78, 17); rc(q, 'rgba(255,255,255,0.15)', 18, 200, 78, 3);
    q.strokeStyle = 'rgba(0,0,0,0.4)'; q.strokeRect(1.5, 1.5, w - 3, h - 3);
  });
  reg(eg, R.vend, display);

  // AC condenser: fan blades behind a wire guard
  reg(g, R.ac, (q, w, h) => {
    rc(q, '#d5d3c9', 0, 0, w, h); disc(q, '#23282a', 72, 64, 54);
    for (let k = 0; k < 4; k++) {
      q.fillStyle = '#4b5254'; q.beginPath(); q.moveTo(72, 64); q.arc(72, 64, 47, k * PI / 2, k * PI / 2 + 0.85); q.fill();
    }
    disc(q, '#6a7071', 72, 64, 12);
    q.strokeStyle = '#c9c8bf'; q.lineWidth = 1.3;
    for (let r = 9; r < 56; r += 5) { q.beginPath(); q.arc(72, 64, r, 0, PI * 2); q.stroke(); }
    for (let k = 0; k < 12; k++) {
      const a = k * PI / 6;
      q.beginPath(); q.moveTo(72 + Math.cos(a) * 9, 64 + Math.sin(a) * 9); q.lineTo(72 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); q.stroke();
    }
    rc(q, 'rgba(0,0,0,0.35)', 138, 4, 1.5, 120);
    for (let y = 70; y < 116; y += 6) rc(q, 'rgba(0,0,0,0.32)', 147, y, 36, 2);
    rc(q, '#8f9896', 148, 14, 30, 7);
    for (let k = 0; k < 9; k++) rc(q, 'rgba(122,74,38,' + rnd() * 0.25 + ')', rnd() * w, 90 + rnd() * 20, 1 + rnd() * 3, 40);
    q.strokeStyle = 'rgba(0,0,0,0.4)'; q.strokeRect(1, 1, w - 2, h - 2);
  });

  g.drawImage(sf.paper.c, R.paper[0], R.paper[1], 128, 128);
  eg.drawImage(sf.paper.c, R.paper[0], R.paper[1], 128, 128);

  // Chalk menu and ink-on-paper menu
  const items = [['珈琲', '480'], ['抹茶', '520'], ['定食', '890'], ['団子', '350'], ['ピザ', '980']];
  R.menu.forEach((r, i) => reg(g, r, (q, w, h) => {
    rc(q, i ? '#e5d9ba' : '#26352f', 0, 0, w, h);
    if (!i) for (let k = 0; k < 40; k++) rc(q, 'rgba(230,235,225,0.035)', rnd() * w, rnd() * h, 30 * rnd(), 6);
    const ink = i ? '#33251d' : '#ece9dc';
    tx(q, '本日のおすすめ', w / 2, 15, 12, i ? '#9c3326' : '#f0cf7c', 84);
    rc(q, ink, 10, 25, w - 20, 1);
    items.forEach((t, k) => { tx(q, t[0], 28, 38 + k * 18, 13, ink); tx(q, t[1], 72, 38 + k * 18, 12, ink); });
  }));

  reg(g, R.mail, (q) => {
    rc(q, '#9c3a2d', 0, 0, 64, 64); rc(q, '#5f211a', 6, 12, 52, 9); rc(q, '#1c1210', 8, 14, 48, 4);
    tx(q, '〒', 32, 42, 24, '#eee2cc'); disc(q, '#c9b98b', 54, 56, 2.5);
  });
  reg(g, R.meter, (q) => {
    rc(q, '#a9aca6', 0, 0, 64, 64); disc(q, '#5d6262', 32, 28, 23); disc(q, '#dfe0d6', 32, 28, 19);
    rc(q, '#222', 20, 21, 24, 8); tx(q, '04127', 32, 25.5, 8, '#eee'); rc(q, '#8f3a2e', 18, 34, 28, 1.5); rc(q, '#70756f', 24, 52, 16, 10);
  });
  ['田中', '佐藤'].forEach((s, i) => reg(g, R.name[i], (q, w, h) => {
    rc(q, i ? '#c9c5ba' : '#a77c4e', 0, 0, w, h);
    for (let k = 0; k < 30; k++) rc(q, 'rgba(50,30,15,' + rnd() * 0.18 + ')', rnd() * w, 0, 1, h);
    tx(q, s[0], w / 2, 29, 34, '#241a14'); tx(q, s[1], w / 2, 68, 34, '#241a14');
    q.strokeStyle = 'rgba(0,0,0,0.45)'; q.strokeRect(1, 1, w - 2, h - 2);
  }));

  // Red paper lantern
  const lamp = (q, w, h) => {
    rc(q, '#b43a26', 0, 0, w, h);
    for (let y = 0; y < h; y += 11) { rc(q, 'rgba(60,8,2,0.42)', 0, y, w, 2); rc(q, 'rgba(255,190,120,0.16)', 0, y + 4, w, 4); }
    for (const x of [32, 96]) { tx(q, '食', x, 66, 42, '#1f100c'); tx(q, '事', x, 112, 42, '#1f100c'); }
  };
  reg(g, R.lamp, lamp); eg.globalAlpha = 0.6; reg(eg, R.lamp, lamp); eg.globalAlpha = 1;

  reg(g, R.fruit, (q, w, h) => {
    rc(q, '#2c1d12', 0, 0, w, h);
    for (let k = 0; k < 60; k++) {
      const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 3;
      disc(q, '#5c2f10', x + 1, y + 2, r + 1); disc(q, ['#cf7a22', '#d98a2b', '#c56c1d'][k % 3], x, y, r);
      disc(q, 'rgba(255,225,165,0.35)', x - 3, y - 4, 3.5); disc(q, '#57622c', x + 2, y + 1, 1.6);
    }
  });
  reg(g, R.plate, (q, w, h) => {
    rc(q, '#d9dad2', 0, 0, w, h); rc(q, '#2f5474', 0, 0, w, 66);
    tx(q, '桜', 32, 20, 24, '#eee'); tx(q, '町', 32, 47, 24, '#eee'); tx(q, '2-14', 32, 88, 20, '#2b3238');
  });
  reg(g, R.haz, (q, w, h) => {
    rc(q, '#c9a02c', 0, 0, w, h); q.fillStyle = '#26241f';
    for (let x = -64; x < w; x += 48) { q.beginPath(); q.moveTo(x, h); q.lineTo(x + 24, h); q.lineTo(x + 88, 0); q.lineTo(x + 64, 0); q.fill(); }
  });

  // Shared grime over the complete atlas
  const I = g.getImageData(0, 0, S, S), d = I.data;
  for (let i = 0, k = 0; k < d.length; i++, k += 4) {
    const m = 0.84 + sf.A[i] * 0.16 + (sf.F[i] - 0.5) * 0.12;
    d[k] *= m; d[k + 1] *= m * 0.995; d[k + 2] *= m * 0.975;
  }
  g.putImageData(I, 0, 0);
  return { c, e };
}

// Alpha foliage: left half leafy, right half blossoming
function makeLeaves(rnd) {
  const c = canvas(256), g = c.getContext('2d');
  for (let half = 0; half < 2; half++) {
    g.save(); g.beginPath(); g.rect(half * 128 + 2, 0, 124, 256); g.clip(); g.translate(half * 128 + 64, 250);
    g.strokeStyle = '#4b4a2b'; g.lineWidth = 2.5;
    for (let k = 0; k < 9; k++) {
      g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo((rnd() - 0.5) * 30, -90, (rnd() - 0.5) * 100, -130 - rnd() * 95); g.stroke();
    }
    for (let k = 0; k < 130; k++) {
      const t = rnd(), w = 54 * Math.sin(PI * (0.14 + t * 0.78)), x = (rnd() * 2 - 1) * w, y = -25 - t * 205;
      const l = 9 + rnd() * 9, v = 0.55 + (k / 130) * 0.5;
      g.save(); g.translate(x, y); g.rotate(x * 0.02 + (rnd() - 0.5) * 1.8);
      g.fillStyle = 'rgb(' + [92 + rnd() * 28, 122 + rnd() * 24, 56 + rnd() * 16].map((q) => Math.round(q * v)).join(',') + ')';
      g.beginPath(); g.moveTo(0, l); g.quadraticCurveTo(l * 0.65, 0, 0, -l); g.quadraticCurveTo(-l * 0.65, 0, 0, l); g.fill();
      g.strokeStyle = 'rgba(205,215,150,0.4)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, l); g.lineTo(0, -l); g.stroke();
      g.restore();
      if (half && k > 60 && k % 4 === 0) {
        for (let p = 0; p < 5; p++) {
          const a = p * PI * 0.4 + k;
          g.fillStyle = p % 2 ? '#dfa0ae' : '#ebbcc4';
          g.beginPath(); g.arc(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5, 4.2, 0, PI * 2); g.fill();
        }
        g.fillStyle = '#b7853f'; g.beginPath(); g.arc(x, y, 2, 0, PI * 2); g.fill();
      }
    }
    g.restore();
  }
  return c;
}

// World-space damp line and broad stain variation, hides texture repetition.
function weather(m, k, groundY) {
  const old = m.onBeforeCompile, nl = '\n', K = k.toFixed(2), Y = groundY.toFixed(3);
  const id = 'bt-weather-' + K + Y + (old ? old.toString() : '');
  m.onBeforeCompile = function (s, r) {
    if (old) old.call(this, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>' + nl + 'varying vec3 vBtW;')
      .replace('#include <project_vertex>', '#include <project_vertex>' + nl + 'vBtW=(modelMatrix*vec4(transformed,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>' + nl + 'varying vec3 vBtW;')
      .replace('#include <map_fragment>', '#include <map_fragment>' + nl +
        'float btM=0.5+0.25*sin(vBtW.x*0.61+vBtW.z*0.43+sin(vBtW.y*0.9))+0.25*sin(vBtW.z*1.13-vBtW.x*0.37+vBtW.y*0.31);' + nl +
        'float btD=(1.0-smoothstep(0.0,0.55+0.6*btM,vBtW.y-' + Y + '))*0.8+btM*0.2;' + nl +
        'diffuseColor.rgb*=mix(vec3(1.0),vec3(0.66,0.62,0.53),btD*' + K + ');');
  };
  m.customProgramCacheKey = () => id;
}

export function enhanceBuildings(THREE, buildingsGroup, config = {}, options = {}) {
  config = config || {}; options = options || {};
  const rnd = rng(options.seed || 7305), textures = {}, saved = [], groundY = num(options.groundY, config.groundY, 0);
  const groundAt = (x, z) => (typeof options.groundHeight === 'function' ? num(options.groundHeight(x, z), groundY) : groundY);

  // ---------- textures ----------
  const tex = (name, c, srgb, metres) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) { if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = 3001; }
    if (metres) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); }
    t.anisotropy = 4; t.name = 'bt-' + name; textures[name] = t;
    return t;
  };
  const sf = makeSurfaces(rnd), set = {};
  for (const [k, m] of [['plaster', 4], ['wood', 2], ['roof', 2], ['paint', 2], ['stone', 1.5], ['paper', 1]]) {
    set[k] = { map: tex(k + 'Map', sf[k].c, true, m), bump: tex(k + 'Bump', sf[k].b, false, m) };
  }
  const at = makeAtlas(rnd, sf);
  const atlasMap = tex('atlasMap', at.c, true), atlasGlow = tex('atlasGlow', at.e, true), leafMap = tex('leafMap', makeLeaves(rnd), true);

  // Newer three.js normalises surface derivatives in bump mapping; older releases use metres.
  const chunk = (THREE.ShaderChunk && THREE.ShaderChunk.bumpmap_pars_fragment) || 'normalize( dFdx';
  const unitBump = /normalize\(\s*dFdx/.test(chunk), bs = (a, b) => (unitBump ? a : b);

  const meshes = {};
  for (const k of ['plaster', 'wood', 'paint', 'sign', 'glow', 'roof']) meshes[k] = buildingsGroup.getObjectByName('buildings-' + k);
  const apply = (k, src, scale, rough, grime) => {
    const mesh = meshes[k]; if (!mesh) return;
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const o = { m, hex: m.emissive ? m.emissive.getHex() : 0, v: {} };
    for (const p of ['map', 'bumpMap', 'bumpScale', 'emissiveMap', 'emissiveIntensity', 'roughness', 'onBeforeCompile', 'customProgramCacheKey', 'vertexColors']) o.v[p] = m[p];
    saved.push(o);
    // Lettering that already exists on signs is kept.
    const keep = k === 'sign' && m.map;
    if (!keep) { m.map = src.map; m.bumpMap = src.bump; m.bumpScale = scale; }
    m.vertexColors = true; m.roughness = rough;
    if (k === 'glow' && m.emissive) {
      m.emissiveMap = src.map;
      if (!o.hex) { m.emissive.set(0xffc98a); m.emissiveIntensity = 0.7; }
    }
    if (grime) weather(m, grime, groundY);
    m.needsUpdate = true;
  };
  apply('plaster', set.plaster, bs(0.7, 0.006), 0.94, 0.55);
  apply('wood', set.wood, bs(1.2, 0.01), 0.82, 0.4);
  apply('roof', set.roof, bs(2, 0.03), 0.62, 0);
  apply('paint', set.paint, bs(0.6, 0.004), 0.6, 0.35);
  apply('sign', set.paint, bs(0.5, 0.004), 0.65, 0);
  apply('glow', set.paper, bs(0.5, 0.004), 0.8, 0);

  // ---------- merged geometry batches ----------
  const B = {};
  for (const k of ['wood', 'metal', 'stone', 'atlas', 'leaf']) B[k] = { p: [], n: [], u: [], c: [], i: [] };
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), col = new THREE.Color();
  const mat = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scl = new THREE.Vector3(), cur = new THREE.Matrix4();

  // o.r = atlas rect, o.box = box size in metres, o.s = uv scale in metres
  const put = (key, g, m, hex, o = {}) => {
    const b = B[key], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = b.p.length / 3, off = rnd() * 7;
    nm.getNormalMatrix(m); col.set(hex);
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(m); n.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
      if (o.up) n.set(n.x * 0.35, 0.9, n.z * 0.35).normalize();
      let a = U.getX(k), c = U.getY(k);
      if (o.r) { a = (o.r[0] + 1.5 + a * (o.r[2] - 3)) / S; c = 1 - (o.r[1] + 1.5 + (1 - c) * (o.r[3] - 3)) / S; }
      else if (o.box) {
        const f = k >> 2, su = f < 2 ? o.box[2] : o.box[0], sv = (f >> 1) === 1 ? o.box[2] : o.box[1];
        a *= su; c *= sv; if (su > sv) { const t = a; a = c; c = t; }
        a += off; c += off * 0.37;
      } else if (o.s) { a = a * o.s[0] + off; c = c * o.s[1] + off; }
      const s = n.y < -0.6 ? 0.6 : 1;
      b.p.push(v.x, v.y, v.z); b.n.push(n.x, n.y, n.z); b.u.push(a, c); b.c.push(col.r * s, col.g * s, col.b * s);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) b.i.push(g.index.getX(k) + base);
    else for (let k = 0; k < P.count; k++) b.i.push(k + base);
    g.dispose();
  };
  const geo = (key, g, x, y, z, hex, o, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    mat.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), scl.set(sx, sy, sz)).premultiply(cur);
    put(key, g, mat, hex, o);
  };
  const box = (key, w, h, d, x, y, z, hex, rx, ry, rz) => geo(key, new THREE.BoxGeometry(w, h, d), x, y, z, hex, { box: [w, h, d] }, rx, ry, rz);
  const cyl = (key, rt, rb, h, seg, x, y, z, hex, rx, ry, rz) => geo(key, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, hex, { s: [PI * 2 * Math.max(rt, rb), h] }, rx, ry, rz);
  const quad = (r, w, h, x, y, z, rx, ry, rz) => geo('atlas', new THREE.PlaneGeometry(w, h), x, y, z, 0xffffff, { r }, rx, ry, rz);
  const rod = (key, a, b, r, hex, seg = 6, r2 = r) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); if (len < 1e-4) return;
    quat.setFromUnitVectors(UP, d.divideScalar(len));
    mat.compose(pos.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), quat, scl.set(1, 1, 1)).premultiply(cur);
    put(key, new THREE.CylinderGeometry(r2, r, len, seg), mat, hex, { s: [PI * 2 * r, len] });
  };
  const local = new THREE.Matrix4();
  const on = (f, x, y, z, ry = 0) => { cur.copy(f.m).multiply(local.makeRotationY(ry).setPosition(x, y, z)); };

  // ---------- building measurement ----------
  buildingsGroup.updateWorldMatrix(true, true);
  const KIND = ['plaster', 'wood', 'paint', 'sign', 'glow'], DIR = { south: 0, east: PI / 2, north: PI, west: -PI / 2 };
  const findPlace = (id) => {
    const P = config.places || config.buildings || config;
    return (Array.isArray(P) ? P.find((q) => q && (q.id === id || q.name === id || q.key === id)) : P[id]) || {};
  };
  const xz = (p) => {
    p = (p && (p.position || p.pos || p.center)) || p || {};
    return Array.isArray(p) ? [p[0], p.length > 2 ? p[2] : p[1]] : [p.x, p.z];
  };
  const building = (id, dx, dz, rad) => {
    const p = findPlace(id), c = xz(p), x = num(c[0], dx), z = num(c[1], dz);
    const face = options.facings && options.facings[id] !== undefined ? options.facings[id] : p.facing;
    const yaw = num(typeof face === 'string' ? DIR[face.toLowerCase()] : face, p.yaw, p.rotationY, p.rotY, p.rotation, x < 0 ? PI / 2 : -PI / 2);
    const gy = groundAt(x, z), m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, gy, z), inv = m.clone().invert();
    const tris = [], roof = [], t = new THREE.Matrix4();
    for (const k in meshes) {
      const mesh = meshes[k]; if (!mesh || !mesh.geometry) continue;
      const P = mesh.geometry.attributes.position, I = mesh.geometry.index, cnt = I ? I.count : P.count, kind = KIND.indexOf(k);
      t.multiplyMatrices(inv, mesh.matrixWorld);
      for (let i = 0; i + 2 < cnt; i += 3) {
        const q = [];
        for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(t); q.push(v.x, v.y, v.z); }
        if (Math.abs(q[0] + q[3] + q[6]) > rad * 3 || Math.abs(q[2] + q[5] + q[8]) > rad * 3) continue;
        if (kind < 0) roof.push(...q); else { q.push(kind); tris.push(q); }
      }
    }
    const bd = [1e9, -1e9, 1e9, -1e9];
    for (const kind of [0, 1]) {
      if (bd[1] > -1e8) break;
      for (const q of tris) if (q[9] === kind) for (let j = 0; j < 9; j += 3) if (q[j + 1] > 1.2) {
        bd[0] = Math.min(bd[0], q[j]); bd[1] = Math.max(bd[1], q[j]); bd[2] = Math.min(bd[2], q[j + 2]); bd[3] = Math.max(bd[3], q[j + 2]);
      }
    }
    if (bd[1] < -1e8) { bd[0] = -4; bd[1] = 4; bd[2] = -3.5; bd[3] = 3.5; }
    const turn = [(a, b) => [a, b], (a, b) => [-b, a], (a, b) => [-a, -b], (a, b) => [b, -a]];
    let door = options.doors && options.doors[id] !== undefined ? options.doors[id] : p.door;
    if (door && typeof door === 'object') {
      const w = xz(door);
      door = typeof w[0] === 'number' && typeof w[1] === 'number' ? v.set(w[0], 0, w[1]).applyMatrix4(inv).x : 0;
    }
    // Faces: 0 front, 1 local +x, 2 back, 3 local -x. Each has x along the wall and z outward.
    const faces = turn.map((fn, i) => {
      const a = fn(bd[0], bd[2]), b = fn(bd[1], bd[3]), T = [], V = [];
      for (const q of tris) { for (let j = 0; j < 9; j += 3) { const r = fn(q[j], q[j + 2]); T.push(r[0], q[j + 1], r[1]); } T.push(q[9]); }
      for (let j = 0; j < roof.length; j += 3) { const r = fn(roof[j], roof[j + 2]); V.push([r[0], roof[j + 1], r[1]]); }
      return {
        m: new THREE.Matrix4().makeRotationY(yaw + [0, PI / 2, PI, -PI / 2][i]).setPosition(x, gy, z),
        x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), d: Math.max(a[1], b[1]), t: T, roof: V, front: i === 0, door: num(door, 0), used: []
      };
    });
    return { id, x, z, yaw, gy, faces };
  };
  // Outermost wall surface at (x,y) of a face, found in 2D because rays run along z.
  const hit = (f, x, y) => {
    const T = f.t; if (!T.length) return { z: f.d, k: 0 };
    let best = null;
    for (let i = 0; i < T.length; i += 10) {
      const ax = T[i] - x, ay = T[i + 1] - y, bx = T[i + 3] - x, by = T[i + 4] - y, cx = T[i + 6] - x, cy = T[i + 7] - y;
      const a = bx * cy - by * cx, b = cx * ay - cy * ax, c = ax * by - ay * bx, s = a + b + c;
      if (Math.abs(s) < 1e-7 || ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0))) continue;
      const z = (a * T[i + 2] + b * T[i + 5] + c * T[i + 8]) / s;
      if (z < f.d + 1.6 && (!best || z > best.z)) best = { z, k: T[i + 9] };
    }
    return best;
  };
  const seats = (options.sitPoints || config.sitPoints || (buildingsGroup.userData && buildingsGroup.userData.sitPoints) || []);
  const seatXZ = (Array.isArray(seats) ? seats : Object.values(seats)).map(xz).filter((s) => isFinite(s[0]) && isFinite(s[1]));
  const occ = [], SHIFT = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3];
  const free = (x, z, r) => !seatXZ.some((s) => Math.hypot(s[0] - x, s[1] - z) < r + 0.75) && !occ.some((o) => Math.hypot(o[0] - x, o[1] - z) < r + o[2]);
  // Ground slot against a facade, clear of doors, seats and other props
  const stand = (f, x, hw, dp) => {
    for (const s of SHIFT) {
      const X = x + s;
      if (X - hw < f.x0 || X + hw > f.x1 || (f.front && Math.abs(X - f.door) < 1.15 + hw)) continue;
      let z = -1e9;
      for (const y of [0.3, 1.2]) for (const e of [-hw, 0, hw]) { const h = hit(f, X + e, y); if (h && h.z > z) z = h.z; }
      if (z < -1e8) continue;
      z += dp / 2 + 0.06;
      v.set(X, 0, z).applyMatrix4(f.m); const r = Math.max(hw, dp / 2);
      if (!free(v.x, v.z, r)) continue;
      occ.push([v.x, v.z, r]); return [X, z];
    }
    return null;
  };
  // Flat, windowless wall area
  const wall = (f, x, y, w, h) => {
    for (const s of SHIFT) {
      const X = x + s;
      if (X - w / 2 < f.x0 || X + w / 2 > f.x1 || (f.front && Math.abs(X - f.door) < 0.8 + w / 2)) continue;
      if (f.used.some((u) => Math.abs(u[0] - X) < (u[2] + w) / 2 + 0.06 && Math.abs(u[1] - y) < (u[3] + h) / 2 + 0.06)) continue;
      let lo = 1e9, hi = -1e9, ok = true;
      for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const q = hit(f, X + (a * w) / 2, y + (b * h) / 2);
        if (!q || q.k > 1) { ok = false; break; }
        lo = Math.min(lo, q.z); hi = Math.max(hi, q.z);
      }
      if (!ok || hi - lo > 0.09) continue;
      f.used.push([X, y, w, h]); return [X, hi];
    }
    return null;
  };

  // ---------- props ----------
  const STEEL = 0x858b8c, DARK = 0x34383a, BROWN = 0x6b4a33;

  const acUnit = (f, x, y) => {
    const s = wall(f, x, y, 0.9, 0.7); if (!s) return;
    on(f, s[0], y, s[1]);
    box('metal', 0.8, 0.58, 0.3, 0, 0, 0.21, 0xd3d0c5); quad(R.ac, 0.8, 0.58, 0, 0, 0.363);
    for (const e of [-0.3, 0.3]) {
      box('metal', 0.04, 0.04, 0.4, e, -0.31, 0.2, STEEL); rod('metal', [e, -0.6, 0.02], [e, -0.32, 0.36], 0.014, STEEL, 5);
    }
    rod('metal', [0.39, -0.14, 0.14], [0.47, -0.22, 0.04], 0.026, 0xc9c2ae); rod('metal', [0.47, -0.21, 0.04], [0.47, -1.25, 0.04], 0.026, 0xc9c2ae);
  };

  const pot = (f, x, kind, s = 1) => {
    const q = stand(f, x, 0.2 * s, 0.42 * s); if (!q) return;
    on(f, q[0], 0, q[1], rnd() * 6);
    const c = [0x9a5b3f, 0x4c6472, 0x77746a][(rnd() * 3) | 0], h = 0.3 * s;
    const prof = [[0.01, 0], [0.12, 0], [0.155, 0.16], [0.17, 0.27], [0.19, 0.27], [0.19, 0.31], [0.16, 0.31], [0.155, 0.27], [0.01, 0.27]].map((a) => new THREE.Vector2(a[0] * s, a[1] * s));
    geo('stone', new THREE.LatheGeometry(prof, 12), 0, 0, 0, c, { s: [1, 0.6] });
    for (let k = 0; k < 6; k++) {
      const a = k * PI / 3 + rnd() * 0.5, H = (0.55 + rnd() * 0.25) * s, W = 0.44 * s, g = new THREE.PlaneGeometry(W, H, 2, 3), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const t = P.getY(i) / H + 0.5; P.setZ(i, t * t * 0.16 * s - Math.abs(P.getX(i)) * 0.25); }
      g.computeVertexNormals();
      const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, (U.getX(i) * 0.96 + 0.02 + kind) * 0.5);
      geo('leaf', g, Math.sin(a) * 0.05 * s, h * 0.85 + H / 2, Math.cos(a) * 0.05 * s, 0xffffff, { up: true }, 0, a, 0);
    }
  };

  const crate = (x, y, z, ry, fruit) => {
    const keep = cur.clone(); cur.multiply(local.makeRotationY(ry).setPosition(x, y, z));
    const c = [0xb08a5c, 0x9c7a50, 0xa88762][(rnd() * 3) | 0];
    for (const a of [-1, 1]) for (const b of [-1, 1]) box('wood', 0.04, 0.3, 0.04, a * 0.225, 0.15, b * 0.145, c);
    for (let k = 0; k < 3; k++) for (const a of [-1, 1]) {
      box('wood', 0.52, 0.082, 0.016, 0, 0.05 + k * 0.1, a * 0.173, c); box('wood', 0.016, 0.082, 0.33, a * 0.253, 0.05 + k * 0.1, 0, c);
    }
    box('wood', 0.48, 0.02, 0.32, 0, 0.02, 0, c);
    if (fruit) quad(R.fruit, 0.48, 0.32, 0, 0.25, 0, -PI / 2); else box('wood', 0.5, 0.015, 0.34, 0, 0.3, 0, c);
    cur.copy(keep);
  };
  const crates = (f, x) => {
    const q = stand(f, x, 0.3, 0.42); if (!q) return;
    on(f, q[0], 0, q[1]); crate(0, 0, 0, 0.03, false); crate(0.02, 0.31, 0, -0.07, true);
  };

  const barrel = (f, x) => {
    const q = stand(f, x, 0.3, 0.58); if (!q) return;
    on(f, q[0], 0, q[1], rnd() * 6);
    const pr = [[0.01, 0.02], [0.22, 0.02], [0.225, 0], [0.265, 0.18], [0.28, 0.35], [0.265, 0.52], [0.225, 0.7], [0.205, 0.7], [0.205, 0.66], [0.01, 0.66]].map((a) => new THREE.Vector2(a[0], a[1]));
    geo('wood', new THREE.LatheGeometry(pr, 16), 0, 0, 0, 0x8a6240, { s: [2, 0.9] });
    for (const [y, r] of [[0.08, 0.249], [0.22, 0.274], [0.48, 0.274], [0.62, 0.249]]) geo('metal', new THREE.CylinderGeometry(r, r, 0.035, 16, 1, true), 0, y, 0, DARK, { s: [1.7, 0.04] });
  };

  const stoneLantern = (f, x) => {
    const q = stand(f, x, 0.3, 0.62); if (!q) return;
    const c = 0x8d8b82; on(f, q[0], 0, q[1]);
    cyl('stone', 0.25, 0.29, 0.14, 6, 0, 0.07, 0, c); cyl('stone', 0.15, 0.22, 0.08, 12, 0, 0.18, 0, c);
    cyl('stone', 0.09, 0.11, 0.55, 12, 0, 0.48, 0, c); cyl('stone', 0.125, 0.125, 0.05, 12, 0, 0.5, 0, c);
    cyl('stone', 0.24, 0.13, 0.12, 6, 0, 0.81, 0, c);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2; quad(R.paper, 0.2, 0.22, Math.sin(a) * 0.1, 0.98, Math.cos(a) * 0.1, 0, a);
      box('stone', 0.05, 0.24, 0.05, Math.cos(a + PI / 4) * 0.155, 0.98, Math.sin(a + PI / 4) * 0.155, c);
    }
    const pr = [[0.01, 0], [0.33, 0.02], [0.34, 0.07], [0.22, 0.13], [0.12, 0.21], [0.07, 0.25], [0.085, 0.3], [0.06, 0.37], [0.005, 0.43]].map((a) => new THREE.Vector2(a[0], a[1]));
    geo('stone', new THREE.LatheGeometry(pr, 6), 0, 1.09, 0, c, { s: [1.5, 0.7] });
  };

  const bike = (f, x, hex) => {
    const q = stand(f, x, 0.92, 0.5); if (!q) return;
    on(f, q[0], 0, q[1]); cur.multiply(local.makeRotationX(-0.07));
    const m = 'metal', T = (a, b, r = 0.015, c = hex) => rod(m, a, b, r, c, 6);
    for (const wx of [-0.54, 0.54]) {
      geo(m, new THREE.TorusGeometry(0.315, 0.019, 6, 22), wx, 0.335, 0, 0x242424, { s: [2, 0.1] });
      geo(m, new THREE.TorusGeometry(0.293, 0.009, 4, 22), wx, 0.335, 0, 0xb4b8b8, { s: [2, 0.1] });
      geo(m, new THREE.TorusGeometry(0.35, 0.016, 4, 12, PI * 0.8), wx, 0.335, 0, STEEL, { s: [1, 0.1] }, 0, 0, wx < 0 ? 0.35 : 0.25);
      for (let k = 0; k < 7; k++) { const a = k * PI / 7, cx = Math.cos(a) * 0.29, cy = Math.sin(a) * 0.29; rod(m, [wx - cx, 0.335 - cy, 0.008], [wx + cx, 0.335 + cy, -0.008], 0.003, 0xb4b8b8, 3); }
      cyl(m, 0.025, 0.025, 0.1, 8, wx, 0.335, 0, STEEL, PI / 2);
    }
    T([-0.1, 0.3, 0], [-0.22, 0.76, 0]); T([-0.1, 0.3, 0], [0.37, 0.68, 0], 0.02); T([-0.17, 0.52, 0], [0.36, 0.77, 0]);
    T([0.35, 0.84, 0], [0.4, 0.64, 0], 0.02); T([0.33, 0.97, 0], [0.35, 0.84, 0], 0.012, STEEL);
    for (const s of [-0.05, 0.05]) { T([-0.1, 0.3, s * 0.6], [-0.54, 0.335, s], 0.009); T([-0.2, 0.68, s * 0.5], [-0.54, 0.335, s], 0.008); T([0.4, 0.64, s], [0.54, 0.335, s], 0.011); }
    for (const s of [-1, 1]) { T([0.33, 0.97, 0], [0.27, 1.01, s * 0.2], 0.011, STEEL); T([0.27, 1.01, s * 0.2], [0.1, 0.99, s * 0.25], 0.016, 0x2c2420); }
    geo(m, new THREE.SphereGeometry(0.1, 10, 6), -0.25, 0.83, 0, 0x2c2420, { s: [0.5, 0.3] }, 0, 0, 0.08, 1.35, 0.38, 0.95); T([-0.22, 0.74, 0], [-0.24, 0.82, 0], 0.012, STEEL);
    box(m, 0.44, 0.09, 0.02, -0.3, 0.32, 0.055, STEEL); cyl(m, 0.07, 0.07, 0.012, 12, -0.1, 0.3, 0.075, DARK, PI / 2);
    T([-0.1, 0.3, 0.08], [-0.02, 0.16, 0.1], 0.009, STEEL); box(m, 0.08, 0.02, 0.07, -0.01, 0.15, 0.13, DARK);
    T([-0.5, 0.3, -0.07], [-0.58, 0.02, -0.15], 0.01, STEEL); box(m, 0.34, 0.02, 0.13, -0.56, 0.72, 0, STEEL);
    // wire basket
    for (const [y, w] of [[0.7, 0.11], [0.81, 0.125], [0.93, 0.14]]) for (const s of [-1, 1]) {
      rod(m, [0.58 - w, y, s * w], [0.58 + w, y, s * w], 0.005, STEEL, 3); rod(m, [0.58 + s * w, y, -w], [0.58 + s * w, y, w], 0.005, STEEL, 3);
    }
    for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) {
      rod(m, [0.58 + k * 0.055, 0.7, s * 0.11], [0.58 + k * 0.07, 0.93, s * 0.14], 0.0035, STEEL, 3); rod(m, [0.58 + s * 0.11, 0.7, k * 0.055], [0.58 + s * 0.14, 0.93, k * 0.07], 0.0035, STEEL, 3);
    }
  };

  const noren = (f, i) => {
    let z = -1e9;
    for (const e of [-0.95, 0, 0.95]) for (const y of [1.9, 2.25]) { const h = hit(f, f.door + e, y); if (h) z = Math.max(z, h.z); }
    if (z < -1e8) z = f.d;
    on(f, f.door, 0, z + 0.14);
    rod('wood', [-0.98, 2.24, 0], [0.98, 2.24, 0], 0.018, 0x8a6a45, 8);
    for (const e of [-0.93, 0.93]) box('metal', 0.03, 0.05, 0.16, e, 2.23, -0.07, DARK);
    for (let k = 0; k < 3; k++) {
      const g = new THREE.PlaneGeometry(0.585, 0.62, 10, 4), P = g.attributes.position, ph = rnd() * 6, r = R.noren[i];
      for (let j = 0; j < P.count; j++) {
        const t = 0.5 - P.getY(j) / 0.62;
        P.setZ(j, Math.sin(P.getX(j) * 21 + ph) * (0.008 + 0.026 * t) + t * t * 0.035);
      }
      g.computeVertexNormals();
      geo('atlas', g, (k - 1) * 0.605, 1.93, 0, 0xffffff, { r: [r[0] + k * 64, r[1], 64, r[3]] });
      for (const e of [-0.2, 0, 0.2]) quad([r[0] + 8, r[1] + 2, 12, 12], 0.05, 0.05, (k - 1) * 0.605 + e, 2.25, 0.021);
    }
  };

  const menuBoard = (f, x, i) => {
    const q = stand(f, x, 0.3, 0.5); if (!q) return;
    on(f, q[0], 0, q[1], 0.12);
    for (const s of [1, -1]) {
      const a = -s * 0.19, z = s * 0.12;
      for (const e of [-0.25, 0.25]) box('wood', 0.04, 0.92, 0.028, e, 0.45, z, BROWN, a);
      box('wood', 0.5, 0.64, 0.014, 0, 0.53, z - s * 0.015, BROWN, a);
      for (const y of [-0.3, 0.38]) box('wood', 0.46, 0.04, 0.028, 0, 0.47 + y, z - s * y * 0.19, BROWN, a);
    }
    quad(R.menu[i], 0.46, 0.64, 0, 0.5, 0.127, -0.19);
  };

  const vending = (f, x) => {
    const q = stand(f, x, 0.52, 0.72); if (!q) return;
    on(f, q[0], 0, q[1]);
    box('metal', 1, 1.78, 0.66, 0, 0.94, -0.02, 0xb9b6ab); box('metal', 0.94, 0.06, 0.58, 0, 0.03, -0.02, DARK);
    quad(R.vend, 0.95, 1.72, 0, 0.94, 0.318);
    for (const e of [-0.487, 0.487]) box('metal', 0.026, 1.78, 0.04, e, 0.94, 0.325, 0x8f3429);
    box('metal', 1, 0.05, 0.05, 0, 1.82, 0.325, 0x8f3429); box('metal', 0.66, 0.02, 0.05, -0.05, 0.36, 0.335, STEEL);
  };

  const chochin = (f, x) => {
    const h = hit(f, x, 2.35), z = (h ? h.z : f.d) + 0.34; on(f, x, 0, z);
    rod('metal', [0, 2.5, -0.34], [0, 2.5, 0.03], 0.012, DARK); rod('metal', [0, 2.5, 0], [0, 2.38, 0], 0.005, DARK, 4);
    geo('atlas', new THREE.SphereGeometry(0.17, 16, 10), 0, 2.13, 0, 0xffffff, { r: R.lamp }, 0, 0, 0, 1, 1.38, 1);
    for (const y of [1.91, 2.36]) cyl('metal', 0.085, 0.085, 0.045, 12, 0, y, 0, 0x211b18);
  };

  const shoji = (f, x, y) => {
    const s = wall(f, x, y, 1.05, 1); if (!s) return;
    on(f, s[0], y, s[1]); quad(R.paper, 0.9, 0.86, 0, 0, 0.03);
    for (const e of [-1, 1]) { box('wood', 0.07, 1, 0.09, e * 0.48, 0, 0.045, BROWN); box('wood', 0.98, 0.07, 0.09, 0, e * 0.465, 0.045, BROWN); }
    box('wood', 1.14, 0.035, 0.17, 0, -0.52, 0.08, BROWN); box('wood', 1.2, 0.03, 0.3, 0, 0.56, 0.14, BROWN, 0.25);
  };

  const meter = (f, x) => {
    const s = wall(f, x, 1.65, 0.28, 0.34); if (!s) return;
    on(f, s[0], 1.65, s[1]); box('metal', 0.24, 0.3, 0.1, 0, 0, 0.05, 0xa9aca6); quad(R.meter, 0.23, 0.29, 0, 0, 0.102);
    rod('metal', [0, 0.15, 0.04], [0, 0.85, 0.04], 0.015, STEEL); rod('metal', [0, -0.15, 0.04], [0, -0.6, 0.04], 0.015, STEEL);
  };

  const entry = (f, i) => {
    let s = wall(f, f.door + 1.3, 1.25, 0.38, 0.38);
    if (s) { on(f, s[0], 1.25, s[1]); box('metal', 0.34, 0.32, 0.15, 0, 0, 0.075, 0x8f382c); quad(R.mail, 0.32, 0.3, 0, 0, 0.152); box('metal', 0.37, 0.02, 0.19, 0, 0.17, 0.09, 0x74291f, 0.12); }
    s = wall(f, f.door + 1.3, 1.7, 0.18, 0.26);
    if (s) { on(f, s[0], 1.7, s[1]); box('wood', 0.16, 0.24, 0.025, 0, 0, 0.013, BROWN); quad(R.name[i], 0.145, 0.22, 0, 0, 0.027); }
  };

  // Gutters follow measured horizontal eaves; sloping gable edges are skipped.
  const gutters = (b) => b.faces.forEach((f, i) => {
    if (!f.roof.length) return;
    let zm = -1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of f.roof) zm = Math.max(zm, p[2]);
    for (const p of f.roof) if (p[2] > zm - 0.12) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (y1 - y0 > 0.5 || x1 - x0 < 2 || y0 < 1.9) return;
    const c = 0x5b4a40, z = zm + 0.05, y = y0 - 0.02; on(f, 0, 0, 0);
    rod('metal', [x0, y, z], [x1, y, z], 0.055, c, 8);
    for (let x = x0 + 0.3; x < x1; x += 0.9) box('metal', 0.025, 0.13, 0.13, x, y + 0.01, z - 0.02, DARK);
    if (i === 2) return;
    const px = clamp(i === 3 ? x0 + 0.15 : x1 - 0.15, f.x0 + 0.1, f.x1 - 0.1);
    if (f.front && Math.abs(px - f.door) < 1) return;
    let wz = -1e9; for (const h of [0.3, 0.9, 1.6, 2.3]) { const q = hit(f, px, h); if (q) wz = Math.max(wz, q.z); }
    if (wz < -1e8) return;
    wz += 0.06; const ty = Math.max(1.6, y - 0.4);
    rod('metal', [px, y, z], [px, ty, wz], 0.035, c, 8); rod('metal', [px, ty + 0.02, wz], [px, 0.14, wz], 0.035, c, 8); rod('metal', [px, 0.16, wz], [px, 0.05, wz + 0.14], 0.035, c, 8);
    for (let h = 0.6; h < ty; h += 1.1) box('metal', 0.1, 0.03, 0.1, px, h, wz - 0.01, DARK);
    v.set(px, 0, wz).applyMatrix4(f.m); occ.push([v.x, v.z, 0.08]);
  });

  const ridge = (b) => {
    const f = b.faces[0]; if (!f.roof.length) return;
    let top = -1e9; for (const p of f.roof) top = Math.max(top, p[1]);
    const q = [1e9, -1e9, 1e9, -1e9];
    for (const p of f.roof) if (p[1] > top - 0.1) { q[0] = Math.min(q[0], p[0]); q[1] = Math.max(q[1], p[0]); q[2] = Math.min(q[2], p[2]); q[3] = Math.max(q[3], p[2]); }
    const alongX = q[1] - q[0] >= q[3] - q[2], len = alongX ? q[1] - q[0] : q[3] - q[2]; if (len < 1) return;
    const c = 0x555b60;
    on(f, (q[0] + q[1]) / 2, top, (q[2] + q[3]) / 2, alongX ? 0 : PI / 2);
    box('stone', len, 0.1, 0.2, 0, 0.03, 0, c); rod('stone', [-len / 2, 0.1, 0], [len / 2, 0.1, 0], 0.09, c, 8);
    for (let x = -len / 2 + 0.25; x < len / 2 - 0.1; x += 0.36) rod('stone', [x, 0.1, 0], [x + 0.05, 0.1, 0], 0.108, c, 8);
    for (const s of [-1, 1]) {
      const x = (s * len) / 2; box('stone', 0.1, 0.34, 0.38, x, 0.1, 0, c);
      cyl('stone', 0.17, 0.17, 0.13, 14, x, 0.25, 0, c, 0, 0, PI / 2); cyl('stone', 0.075, 0.09, 0.19, 10, x, 0.25, 0, 0x6b7175, 0, 0, PI / 2);
      for (const e of [-1, 1]) geo('stone', new THREE.ConeGeometry(0.05, 0.22, 7), x, 0.43, e * 0.12, c, { s: [0.3, 0.2] }, e * 0.45);
    }
  };

  const pole = (b, wx, wz, trafo, i) => {
    const tx = Math.cos(b.yaw), tz = -Math.sin(b.yaw); let ok = false;
    for (const s of [0, 1, -1, 2, -2]) if (free(wx + tx * s, wz + tz * s, 0.3)) { wx += tx * s; wz += tz * s; ok = true; break; }
    if (!ok) return null;
    occ.push([wx, wz, 0.3]);
    const f = { m: new THREE.Matrix4().makeRotationY(b.yaw).setPosition(wx, groundAt(wx, wz), wz) }; on(f, 0, 0, 0);
    cyl('stone', 0.11, 0.17, 8.6, 12, 0, 4.3, 0, 0xa3a198);
    geo('atlas', new THREE.CylinderGeometry(0.166, 0.173, 0.9, 12, 1, true), 0, 1.1, 0, 0xffffff, { r: R.haz });
    quad(R.plate, 0.2, 0.42, 0, 2.15, 0.168);
    for (let y = 2.9, s = 1; y < 7.4; y += 0.45, s = -s) rod('metal', [0, y, 0], [s * 0.27, y, 0], 0.011, STEEL, 5);
    for (const [y, w] of [[8.2, 1.7], [7.5, 1.3]]) { box('metal', 0.08, 0.08, w, 0.12, y, 0, STEEL); rod('metal', [0.1, y - 0.45, 0], [0.12, y - 0.03, w * 0.34], 0.014, STEEL, 5); }
    const ends = [[0.12, 8.38, -0.75], [0.12, 8.38, 0], [0.12, 8.38, 0.75], [0.12, 6.5, 0.1]];
    for (let k = 0; k < 3; k++) { const e = ends[k]; cyl('stone', 0.035, 0.05, 0.13, 8, e[0], 8.3, e[2], 0xe0ddd2); cyl('stone', 0.055, 0.055, 0.025, 8, e[0], 8.31, e[2], 0xe0ddd2); }
    if (trafo) {
      cyl('metal', 0.24, 0.24, 0.68, 14, -0.4, 6.95, 0, 0x8f9692); cyl('metal', 0.255, 0.255, 0.04, 14, -0.4, 7.3, 0, STEEL);
      for (const e of [-0.1, 0.1]) { cyl('stone', 0.03, 0.045, 0.16, 8, -0.4, 7.39, e, 0xe0ddd2); rod('metal', [-0.4, 7.46, e], [0.1, 8.15, e * 3], 0.008, DARK, 4); }
      box('metal', 0.34, 0.05, 0.12, -0.18, 6.66, 0, DARK);
    } else box('metal', 0.16, 0.5, 0.3, 0, 3.7, i % 2 ? 0.28 : -0.28, 0x9da29e);
    return ends.map((e) => new THREE.Vector3(e[0], e[1], e[2]).applyMatrix4(f.m));
  };
  const wire = (a, b, sag, r) => {
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= sag * 2;
    cur.identity(); put('metal', new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, r, 3, false), cur, 0x24272a, { s: [8, 0.1] });
  };
  const poleLine = (list) => {
    const pts = list.map((b) => new THREE.Vector3(0, 0, b.faces[0].d + 0.7).applyMatrix4(b.faces[0].m)), spots = [];
    spots.push(pts[0].clone().lerp(pts[1], -0.5));
    for (let i = 1; i < pts.length; i++) spots.push(pts[i - 1].clone().lerp(pts[i], 0.5));
    const L = pts.length - 1; spots.push(pts[L].clone().lerp(pts[L - 1], -0.5));
    const ends = spots.map((p, i) => pole(list[Math.min(i, L)], p.x, p.z, i % 2 === 1, i));
    let prev = null;
    for (const e of ends) { if (e && prev) e.forEach((p, k) => wire(prev[k], p, k === 3 ? 0.55 : 0.38, k === 3 ? 0.02 : 0.012)); if (e) prev = e; }
    // service drop to every building
    list.forEach((b, i) => {
      const e = ends[i]; if (!e) return;
      const f = b.faces[0]; let best = null;
      for (const x of [f.x0 + 0.3, f.x1 - 0.3]) {
        const h = hit(f, x, 2.85); if (!h) continue;
        const w = new THREE.Vector3(x, 2.85, h.z + 0.05).applyMatrix4(f.m), d = w.distanceTo(e[3]);
        if (!best || d < best.d) best = { w, d, x, z: h.z };
      }
      if (best) { wire(e[3], best.w, 0.25, 0.01); on(f, best.x, 2.85, best.z); box('metal', 0.06, 0.1, 0.08, 0, 0, 0.03, STEEL); }
    });
  };

  // ---------- layout ----------
  const shops = [['cafe', -34, -20, 9], ['pizza', -34, 0, 9], ['restaurant', -34, 20, 9]].map((d) => building(...d));
  const homes = [['houseA', 34, 14, 7.6], ['houseB', 34, 30, 7.6]].map((d) => building(...d));
  [...shops, ...homes].forEach((b) => { gutters(b); ridge(b); });
  shops.forEach((b, i) => {
    const f = b.faces[0], d = f.door; noren(f, i);
    menuBoard(f, d + 1.65, i % 2); pot(f, d - 1.5, i === 0 ? 1 : 0, 1.15);
    if (i === 0) { bike(f, f.x1 - 1.1, 0x54706a); crates(f, f.x0 + 0.6); }
    if (i === 1) { vending(f, f.x1 - 0.7); barrel(f, f.x0 + 0.5); crates(f, f.x0 + 1.3); }
    if (i === 2) { chochin(f, d + 1.3); chochin(f, d - 1.3); stoneLantern(f, f.x1 - 0.5); barrel(f, f.x0 + 0.5); }
    pot(f, f.x0 + 1.9, 1); pot(f, f.x1 - 1.8, i === 1 ? 1 : 0, 0.85);
    acUnit(b.faces[1], -0.6, 2.5); acUnit(b.faces[3], 0.6, 2.5); meter(b.faces[1], 1.3);
  });
  homes.forEach((b, i) => {
    const f = b.faces[0], d = f.door; entry(f, i);
    stoneLantern(f, d - 1.9); pot(f, d + 1.6, 1, 1.1); pot(f, f.x1 - 0.4, 0); pot(f, f.x0 + 0.4, i ? 1 : 0, 0.9);
    shoji(f, d - 2.4, 1.6); shoji(b.faces[1], 1.2, 1.6);
    acUnit(b.faces[3], -0.5, 2.4); meter(b.faces[1], -1.3);
    bike(b.faces[i ? 3 : 1], 0, i ? 0x7d3c34 : 0x46586b);
  });
  poleLine(shops); poleLine(homes);

  // ---------- final meshes ----------
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
  const mats = {
    wood: std({ map: set.wood.map, bumpMap: set.wood.bump, bumpScale: bs(1, 0.006), roughness: 0.82 }),
    metal: std({ map: set.paint.map, bumpMap: set.paint.bump, bumpScale: bs(0.4, 0.002), roughness: 0.52, metalness: 0.25 }),
    stone: std({ map: set.stone.map, bumpMap: set.stone.bump, bumpScale: bs(0.9, 0.005), roughness: 0.92 }),
    atlas: std({ map: atlasMap, bumpMap: atlasMap, bumpScale: bs(0.5, 0.002), roughness: 0.78, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: atlasGlow, emissiveIntensity: num(options.glowIntensity, 0.75) }),
    leaf: std({ map: leafMap, alphaTest: 0.42, roughness: 0.85, side: THREE.DoubleSide })
  };
  const layer = new THREE.Group(); layer.name = 'building-details';
  let addedDrawCalls = 0;
  for (const k in B) {
    const b = B[k]; if (!b.i.length) { continue; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    g.setIndex(b.i); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mats[k]); mesh.name = 'details-' + k;
    mesh.receiveShadow = true; mesh.castShadow = options.shadows !== false && (k === 'wood' || k === 'metal' || k === 'stone');
    layer.add(mesh);
    addedDrawCalls += 1 + (mesh.castShadow ? 1 : 0);
  }
  buildingsGroup.add(layer);
  const texOut = {};
  for (const k in set) { texOut[k] = set[k].map; texOut[k + 'Bump'] = set[k].bump; }
  texOut.atlas = atlasMap; texOut.atlasGlow = atlasGlow; texOut.leaf = leafMap;
  let t = 0;
  const update = (time, delta) => {
    t = time;
    const flicker = 0.72 + Math.sin(t * 7.3) * 0.04 + Math.sin(t * 13.7) * 0.03;
    mats.atlas.emissiveIntensity = num(options.glowIntensity, 0.75) * flicker / 0.75;
  };
  const dispose = () => {
    buildingsGroup.remove(layer);
    layer.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in mats) mats[k].dispose();
    for (const k in texOut) texOut[k].dispose();
  };
  return { textures: texOut, addedDrawCalls, update, dispose };
}
