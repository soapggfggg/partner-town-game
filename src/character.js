// character.js - procedural stylised humanoid, male / female, one skinned draw call.
// GRAPHIC ENHANCE: lofted anatomy with painted cloth, hair and face in one 512 px atlas.
// MOTION GRAPHICS: walk / run / sit / seiza / wave / bow blended procedurally, no clips.
// Forward is +z, character's left is +x, feet at y = 0. Nothing allocates per frame.
const PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// bones: name, parent, bind position
const J = [
  ['hips', -1, 0, 0.95, 0], ['spine', 0, 0, 1.06, 0], ['chest', 1, 0, 1.22, 0], ['neck', 2, 0, 1.42, -0.005], ['head', 3, 0, 1.49, 0],
  ['armL', 2, 0.172, 1.375, 0], ['foreL', 5, 0.212, 1.11, 0], ['handL', 6, 0.233, 0.885, 0.005],
  ['armR', 2, -0.172, 1.375, 0], ['foreR', 8, -0.212, 1.11, 0], ['handR', 9, -0.233, 0.885, 0.005],
  ['thighL', 0, 0.088, 0.9, 0], ['shinL', 11, 0.094, 0.5, 0.004], ['footL', 12, 0.098, 0.09, -0.01],
  ['thighR', 0, -0.088, 0.9, 0], ['shinR', 14, -0.094, 0.5, 0.004], ['footR', 15, -0.098, 0.09, -0.01],
  ['skirtL', 0, 0.07, 0.93, 0], ['skirtR', 0, -0.07, 0.93, 0]
];
const B = {}; J.forEach((j, i) => { B[j[0]] = i; });
const CELL = {
  face: [0, 0, 512, 256], torso: [0, 256, 256, 128], sleeve: [256, 256, 128, 128], legs: [384, 256, 128, 128],
  skin: [0, 384, 128, 128], hair: [128, 384, 128, 128], shoe: [256, 384, 128, 128], skirt: [384, 384, 128, 128]
};
// skull profile, crown to chin: y, half width, half depth, z offset
const SKULL = [
  [1.768, 0.001, 0.001, -0.004], [1.761, 0.034, 0.042, -0.004], [1.745, 0.056, 0.07, -0.003], [1.72, 0.071, 0.087, -0.002], [1.69, 0.077, 0.094, 0],
  [1.66, 0.0785, 0.095, 0.002], [1.635, 0.0775, 0.093, 0.004], [1.61, 0.0755, 0.09, 0.006], [1.585, 0.073, 0.087, 0.009], [1.56, 0.07, 0.083, 0.012],
  [1.535, 0.064, 0.076, 0.016], [1.51, 0.055, 0.064, 0.023], [1.49, 0.041, 0.047, 0.032], [1.478, 0.022, 0.026, 0.04], [1.475, 0.001, 0.001, 0.042]
];
function skull(y) {
  for (let i = 1; i < SKULL.length; i++) if (y >= SKULL[i][0]) {
    const a = SKULL[i - 1], b = SKULL[i], t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1);
    return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
  }
  return [0.05, 0.06, 0.02];
}

function paint(female) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  let s = female ? 77 : 41; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const cell = (n, fn) => { const k = CELL[n]; g.save(); g.beginPath(); g.rect(...k); g.clip(); g.translate(k[0], k[1]); fn(k[2], k[3]); g.restore(); };
  const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const weave = (w, h, n, a) => { for (let i = 0; i < n; i++) fill(R() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`, R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); };
  const SK = female ? ['#f2d0b8', '#e3b196', '#c5605f'] : ['#e7c0a2', '#cf9f80', '#b0695c'];
  const HAIR = female ? ['#4b3127', '#7a5140', '#2b1b16'] : ['#2a2220', '#54443c', '#151010'];

  cell('face', (w, h) => {
    const X = (m) => w / 2 + Math.asin(clamp(m / 0.0775, -1, 1)) / 1.309 * 0.4 * w, Y = (y) => (1 - (y - 1.475) / 0.293) * h;
    fill(SK[0], 0, 0, w, h);
    const glow = (x, y, r, col, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); };
    for (const k of [-1, 1]) {
      glow(X(k * 0.046), Y(1.588), 46, female ? 'rgba(232,112,108,.30)' : 'rgba(205,105,85,.20)', 0.8);
      glow(X(k * 0.032), Y(1.643), 42, 'rgba(140,82,62,.20)', 0.55);
      glow(X(k * 0.01), Y(1.578), 15, 'rgba(150,84,62,.26)', 0.8);
    }
    glow(w / 2, Y(1.5), 90, 'rgba(150,90,70,.22)', 0.4);
    for (const k of [-1, 1]) { // eyes, lids, brows
      const a = X(k * 0.019), b = X(k * 0.046), y = Y(1.633), m = (a + b) / 2, hw = Math.abs(b - a) / 2, eh = female ? 15 : 12;
      g.save(); g.beginPath(); g.moveTo(a, y + 3); g.quadraticCurveTo(m - k * 4, y - eh * 1.25, b, y - 2); g.quadraticCurveTo(m + k * 3, y + eh * 0.95, a, y + 3); g.closePath();
      g.fillStyle = '#fbf6f0'; g.fill(); g.clip();
      const ix = m - k * 1, ir = female ? 12.5 : 11, q = g.createRadialGradient(ix, y + 4, 1, ix, y, ir);
      q.addColorStop(0, '#8a5a3a'); q.addColorStop(0.6, '#4b2d1e'); q.addColorStop(1, '#22130d');
      g.fillStyle = q; g.beginPath(); g.ellipse(ix, y - 0.5, ir, ir * 1.02, 0, 0, 7); g.fill();
      g.fillStyle = '#120a08'; g.beginPath(); g.arc(ix, y - 0.5, ir * 0.45, 0, 7); g.fill();
      fill('rgba(60,30,24,.28)', m - hw, y - eh, hw * 2, 6);
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(ix + 4, y - 5, 3, 2.6, 0, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = '#2a1712'; g.lineCap = 'round'; g.lineWidth = female ? 3.6 : 2.6; g.beginPath(); g.moveTo(a, y + 2); g.quadraticCurveTo(m - k * 4, y - eh * 1.28, b + k * (female ? 5 : 1), y - (female ? 6 : 3)); g.stroke();
      g.strokeStyle = 'rgba(120,66,50,.5)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a + k * 4, y - eh * 0.75); g.quadraticCurveTo(m, y - eh * 1.5, b, y - 9); g.stroke();
      g.beginPath(); g.moveTo(a + k * 6, y + 7); g.quadraticCurveTo(m, y + eh * 0.75, b - k * 2, y + 2); g.stroke();
      g.strokeStyle = HAIR[0]; g.globalAlpha = 0.82; g.lineWidth = female ? 4 : 6.5; g.beginPath(); g.moveTo(a - k * 3, Y(1.656)); g.quadraticCurveTo(m, Y(female ? 1.669 : 1.665), b + k * 4, Y(1.655)); g.stroke(); g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(120,62,48,.5)'; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(X(k * 0.0065), Y(1.572), 3.4, 1.9, 0, 0, 7); g.fill(); }
    const my = Y(1.541), mw = female ? 24 : 27; // lips
    g.fillStyle = SK[2]; g.globalAlpha = female ? 0.78 : 0.42; g.beginPath(); g.moveTo(w / 2 - mw, my); g.quadraticCurveTo(w / 2 - 9, my - 8, w / 2, my - 4.5); g.quadraticCurveTo(w / 2 + 9, my - 8, w / 2 + mw, my); g.quadraticCurveTo(w / 2, my + 14, w / 2 - mw, my); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(96,36,34,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2 - mw - 1, my - 1.5); g.quadraticCurveTo(w / 2, my + 4, w / 2 + mw + 1, my - 1.5); g.stroke();
    fill(HAIR[2], 0, 0, w, Y(1.715)); fill(HAIR[2], 0, 0, w * 0.1, Y(1.53)); fill(HAIR[2], w * 0.9, 0, w * 0.1, Y(1.53));
    for (let i = 0; i < 700; i++) fill('rgba(150,92,70,.05)', R() * w, R() * h, 2, 2);
  });
  cell('skin', (w, h) => { fill(SK[0], 0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(160,96,76,.22)'); q.addColorStop(0.3, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(206,110,96,.22)'); g.fillStyle = q; g.fillRect(0, 0, w, h); weave(w, h, 300, 0.02); });
  cell('hair', (w, h) => {
    fill(HAIR[0], 0, 0, w, h);
    for (let i = 0; i < 420; i++) { const x = R() * w; g.strokeStyle = HAIR[R() < 0.45 ? 1 : 2]; g.globalAlpha = 0.2 + R() * 0.35; g.lineWidth = 0.6 + R() * 1.4; g.beginPath(); g.moveTo(x, R() * h * 0.4); g.quadraticCurveTo(x + (R() - 0.5) * 8, h * 0.5, x + (R() - 0.5) * 8, h); g.stroke(); }
    g.globalAlpha = 1; const q = g.createLinearGradient(0, h * 0.12, 0, h * 0.5); q.addColorStop(0, 'rgba(255,225,190,0)'); q.addColorStop(0.5, 'rgba(255,225,190,.2)'); q.addColorStop(1, 'rgba(255,225,190,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  const knit = (w, h, base, dark) => { fill(base, 0, 0, w, h); for (let x = 0; x < w; x += 5) for (let y = 0; y < h; y += 4) { g.strokeStyle = dark; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2.5, y + 3); g.lineTo(x + 5, y); g.stroke(); } };
  const denim = (w, h, base) => { fill(base, 0, 0, w, h); for (let i = -h; i < w; i += 3) { g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); } weave(w, h, 900, 0.05); };
  cell('torso', (w, h) => {
    const m = w / 2;
    if (female) {
      knit(w, h, '#efe3cb', 'rgba(126,98,62,.24)');
      for (const x of [-34, -16, 16, 34]) { g.strokeStyle = 'rgba(120,92,58,.34)'; g.lineWidth = 2; g.beginPath(); for (let y = 16; y < h; y += 2) g.lineTo(m + x + Math.sin(y * 0.28) * 3, y); g.stroke(); }
      fill('rgba(120,92,58,.25)', 0, h - 12, w, 2); for (let x = 0; x < w; x += 4) fill('rgba(120,92,58,.22)', x, h - 11, 1, 11); fill('#fbf7ef', 0, 0, w, 9); fill('rgba(110,80,50,.35)', 0, 9, w, 1.5);
    } else {
      denim(w, h, '#34465f'); // indigo work jacket over a white tee
      g.fillStyle = '#eee9df'; g.beginPath(); g.moveTo(m - 19, 0); g.lineTo(m, 52); g.lineTo(m + 19, 0); g.closePath(); g.fill();
      g.fillStyle = '#26364c'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(m + k * 19, 0); g.lineTo(m + k * 2, 54); g.lineTo(m + k * 15, 50); g.lineTo(m + k * 31, 10); g.lineTo(m + k * 30, 0); g.closePath(); g.fill(); }
      fill('rgba(12,20,32,.75)', m - 1, 52, 2, h); for (let y = 62; y < h - 8; y += 17) { g.fillStyle = '#b98f57'; g.beginPath(); g.arc(m + 4.5, y, 2, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(214,170,106,.55)'; g.lineWidth = 1; g.setLineDash([3, 2]); for (const k of [-1, 1]) g.strokeRect(m + k * 27 - 10, 52, 20, 24); g.beginPath(); g.moveTo(0, h - 6); g.lineTo(w, h - 6); g.stroke(); g.setLineDash([]);
    }
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0.2, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(20,16,30,.24)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  cell('sleeve', (w, h) => { if (female) knit(w, h, '#efe3cb', 'rgba(126,98,62,.24)'); else denim(w, h, '#34465f'); fill(female ? 'rgba(120,92,58,.3)' : 'rgba(16,24,38,.5)', 0, h - 16, w, 2); });
  cell('legs', (w, h) => { if (female) { fill('#3b3338', 0, 0, w, h); weave(w, h, 700, 0.05); } else { denim(w, h, '#b9a583'); for (const x of [32, 96]) fill('rgba(90,70,44,.4)', x, 0, 1.5, h); fill('rgba(90,70,44,.45)', 0, h - 9, w, 1.5); } });
  cell('shoe', (w, h) => { fill(female ? '#6b4030' : '#e9e4d8', 0, 0, w, h); weave(w, h, 400, 0.05); fill(female ? '#e2d3bb' : '#fbf9f4', 0, 0, w * 0.24, h); fill(female ? '#e2d3bb' : '#fbf9f4', w * 0.76, 0, w * 0.24, h); g.strokeStyle = female ? '#4a2a1e' : '#3c506d'; g.lineWidth = 2; for (let y = 44; y < 84; y += 9) { g.beginPath(); g.moveTo(w * 0.4, y); g.lineTo(w * 0.6, y + 5); g.stroke(); } });
  cell('skirt', (w, h) => { fill('#8f4438', 0, 0, w, h); for (let i = 0; i < 18; i++) { const x = i * w / 18, q = g.createLinearGradient(x, 0, x + w / 18, 0); q.addColorStop(0, 'rgba(40,8,8,.42)'); q.addColorStop(0.35, 'rgba(255,190,160,.1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, 0, w / 18, h); } weave(w, h, 900, 0.045); fill('rgba(40,10,10,.4)', 0, h - 7, w, 1.5); });
  return c;
}

function buildGeometry(THREE, female) {
  const pos = [], uv = [], si = [], sw = [], idx = [], seams = [];
  const put = (cell, rows, seg, f) => { // rows run top to bottom (or heel to toe)
    const b = pos.length / 3, c = CELL[cell];
    for (let r = 0; r < rows; r++) for (let k = 0; k <= seg; k++) {
      const a = -PI + 2 * PI * k / seg, o = f(r, a, k);
      pos.push(o[0], o[1], o[2]); uv.push((c[0] + 2 + o[3] * (c[2] - 4)) / 512, 1 - (c[1] + 2 + (1 - o[4]) * (c[3] - 4)) / 512);
      const w = o[5]; let t = 0; for (const q of w) t += q[1];
      for (let i = 0; i < 4; i++) { si.push(w[i] ? w[i][0] : 0); sw.push(w[i] ? w[i][1] / t : 0); }
      if (r < rows - 1 && k < seg) { const p = b + r * (seg + 1) + k, d = p + seg + 1; idx.push(p, d, d + 1, p, d + 1, p + 1); }
    }
    for (let r = 0; r < rows; r++) seams.push(b + r * (seg + 1), b + r * (seg + 1) + seg);
  };
  // ring: [x, y, z, rx, rz, weights]; pw < 1 gives a boxier, less sausage-like section
  const tube = (cell, rings, seg, pw = 1) => {
    const L = [0]; for (let i = 1; i < rings.length; i++) L.push(L[i - 1] + Math.hypot(rings[i][0] - rings[i - 1][0], rings[i][1] - rings[i - 1][1]) + 1e-4);
    const P = (v) => Math.sign(v) * Math.pow(Math.abs(v), pw);
    put(cell, rings.length, seg, (r, a) => { const q = rings[r]; return [q[0] + P(Math.sin(a)) * q[3], q[1], q[2] + P(Math.cos(a)) * q[4], (a + PI) / (2 * PI), 1 - L[r] / L[L.length - 1], q[5]]; });
  };
  const H = [[B.head, 1]], f = female ? 0.9 : 1;
  // head with nose, sockets, lips and chin sculpted into the loft
  put('face', SKULL.length, 24, (r, a) => {
    const q = SKULL[r], y = q[0], d = Math.abs(a), e = (v, c, w) => Math.exp(-((v - c) * (v - c)) / (w * w));
    let z = d < 0.1 ? (0.021 * e(y, 1.58, 0.017) + 0.009 * e(y, 1.612, 0.02)) * (female ? 0.85 : 1) : 0;
    z += 0.004 * e(y, 1.541, 0.012) * e(a, 0, 0.3) - 0.0055 * e(y, 1.634, 0.014) * e(d, 0.4, 0.2) + 0.003 * e(y, 1.66, 0.012) * e(d, 0.4, 0.3) + 0.004 * e(y, 1.5, 0.012) * e(a, 0, 0.3);
    const u = 0.5 + Math.sign(a) * (d < 1.309 ? d / 1.309 * 0.4 : 0.4 + (d - 1.309) / (PI - 1.309) * 0.1);
    const jaw = female && y < 1.56 ? 0.93 : 1;
    return [Math.sin(a) * q[1] * jaw, y, Math.cos(a) * q[2] + q[3] + z, u, (y - 1.475) / 0.293, H];
  });
  // hair: one cap whose lower edge follows the hairline, with uneven locks
  put('hair', 13, 48, (r, a) => {
    const d = Math.abs(a), t = Math.pow(r / 12, 1.45);
    let yb = female ? lerp(1.692, 1.5, ss(0.72, 0.95, d)) : lerp(1.7, 1.612, ss(0.75, 1.25, d));
    yb = female ? lerp(yb, 1.27, ss(1.15, 1.6, d)) : lerp(yb, 1.515, ss(1.75, 2.3, d));
    yb += Math.sin(a * 11 + 1) * 0.008 + Math.sin(a * 23) * 0.005 - (d < 0.75 ? Math.sin(a * 3.2 + 0.9) * 0.012 : 0);
    const y = lerp(1.787, yb, t), q = skull(clamp(1.475 + (y - 1.475) * 0.945, 1.575, 1.768));
    const o = (0.013 + 0.004 * Math.sin(a * 9 + r * 0.3) + 0.0025 * Math.sin(a * 19) + (female ? 0.004 : 0.003)) * ss(0, 0.2, t);
    const dn = ss(1.56, 1.3, y), w = y > 1.52 ? H : [[B.head, 1 - 0.65 * dn], [B.chest, 0.65 * dn + 0.01]];
    return [Math.sin(a) * (q[0] + o) * (1 + dn * 0.05), y, Math.cos(a) * (q[1] + o) + q[2] - dn * 0.012, (a + PI) / (2 * PI), 1 - t, w];
  });
  const N = [[B.neck, 0.6], [B.head, 0.4]];
  tube('skin', [[0, 1.515, 0, 0.042, 0.046, H], [0, 1.47, -0.004, 0.044, 0.047, N], [0, 1.43, -0.006, 0.049, 0.051, [[B.neck, 0.6], [B.chest, 0.4]]], [0, 1.39, -0.006, 0.07, 0.06, [[B.chest, 1]]]], 16);
  const ch = [[B.chest, 1]], sc = [[B.chest, 0.5], [B.spine, 0.5]], sp = [[B.spine, 0.7], [B.hips, 0.3]], hp = [[B.hips, 1]];
  tube('torso', [
    [0, 1.45, -0.006, 0.058 * f, 0.058, ch], [0, 1.436, -0.006, 0.068 * f, 0.066, ch], [0, 1.418, -0.006, 0.108 * f, 0.08, ch], [0, 1.395, -0.005, 0.152 * f, 0.094, ch],
    [0, 1.35, 0, 0.178 * f, 0.108, ch], [0, 1.28, 0.004, 0.176 * f, female ? 0.122 : 0.118, ch], [0, 1.2, 0.002, 0.164 * f, 0.112, sc], [0, 1.1, 0, (female ? 0.142 : 0.156), 0.104, sp],
    [0, 1.0, 0, (female ? 0.155 : 0.163), 0.11, hp], [0, 0.92, 0, (female ? 0.172 : 0.174), 0.124, hp], [0, female ? 0.9 : 0.85, 0, (female ? 0.168 : 0.177), 0.126, hp], [0, 0.9, 0, 0.1, 0.07, hp]
  ], 28, 0.86);
  for (const s of [1, -1]) {
    const A = s > 0 ? B.armL : B.armR, F = A + 1, D = A + 2, T = s > 0 ? B.thighL : B.thighR, S = T + 1, O = T + 2, g = female ? 0.86 : 1, sx = female ? -0.014 : 0;
    const X = (v) => s * (v + sx);
    tube('sleeve', [
      [X(0.128), 1.412, 0, 0.012, 0.02, [[B.chest, 1]]], [X(0.15), 1.408, 0, 0.042 * g, 0.056 * g, [[B.chest, 0.6], [A, 0.4]]], [X(0.172), 1.38, 0, 0.056 * g, 0.064 * g, [[A, 0.65], [B.chest, 0.35]]],
      [X(0.184), 1.32, 0, 0.056 * g, 0.062 * g, [[A, 1]]], [X(0.197), 1.22, 0, 0.05 * g, 0.056 * g, [[A, 1]]], [X(0.208), 1.14, 0, 0.046 * g, 0.051 * g, [[A, 0.75], [F, 0.25]]], [X(0.214), 1.09, 0, 0.045 * g, 0.05 * g, [[A, 0.25], [F, 0.75]]],
      [X(0.223), 1.0, 0.002, 0.043 * g, 0.047 * g, [[F, 1]]], [X(0.232), 0.905, 0.004, 0.038 * g, 0.042 * g, [[F, 1]]], [X(0.233), 0.895, 0.004, 0.026 * g, 0.03 * g, [[F, 1]]]
    ], 14);
    const h = [[D, 1]];
    tube('skin', [[X(0.233), 0.91, 0.004, 0.02, 0.026, [[F, 0.6], [D, 0.4]]], [X(0.234), 0.875, 0.006, 0.019 * g, 0.03 * g, h], [X(0.236), 0.84, 0.008, 0.017 * g, 0.039 * g, h], [X(0.237), 0.8, 0.01, 0.015 * g, 0.038 * g, h], [X(0.234), 0.76, 0.012, 0.013 * g, 0.033 * g, h], [X(0.228), 0.725, 0.014, 0.01 * g, 0.024 * g, h], [X(0.224), 0.712, 0.014, 0.001, 0.001, h]], 12);
    tube('skin', [[X(0.23), 0.855, 0.034, 0.009, 0.01, h], [X(0.226), 0.83, 0.05, 0.01 * g, 0.011 * g, h], [X(0.222), 0.8, 0.056, 0.009 * g, 0.009 * g, h], [X(0.219), 0.778, 0.056, 0.001, 0.001, h]], 8);
    const l = female ? 0.72 : 1;
    tube('legs', [
      [s * 0.07, 0.96, 0, 0.08, 0.09, [[B.hips, 1]]], [s * 0.086, 0.89, 0, 0.086, 0.1, [[B.hips, 0.5], [T, 0.5]]], [s * 0.09, 0.8, 0, 0.082 * l, 0.092 * l, [[T, 1]]], [s * 0.093, 0.66, 0.004, 0.069 * l, 0.078 * l, [[T, 1]]], [s * 0.094, 0.545, 0.006, 0.06 * l, 0.067 * l, [[T, 0.8], [S, 0.2]]],
      [s * 0.094, 0.48, 0.006, 0.058 * l, 0.066 * l, [[T, 0.2], [S, 0.8]]], [s * 0.096, 0.37, -0.004, 0.059 * l, 0.067 * l, [[S, 1]]], [s * 0.097, 0.24, -0.008, 0.053 * l, 0.059 * l, [[S, 1]]], [s * 0.098, 0.12, -0.01, 0.052 * l, 0.06 * l, [[S, 0.9], [O, 0.1]]], [s * 0.098, 0.09, -0.01, 0.03, 0.035, [[S, 0.6], [O, 0.4]]]
    ], 16);
    // shoe, lofted heel to toe, flat sole
    const sh = [[-0.082, 0.05, 0.006, 0.01], [-0.076, 0.05, 0.028, 0.042], [-0.045, 0.054, 0.036, 0.052], [0.0, 0.056, 0.038, 0.056], [0.045, 0.046, 0.042, 0.046], [0.09, 0.038, 0.046, 0.038], [0.13, 0.033, 0.041, 0.031], [0.158, 0.028, 0.026, 0.022], [0.167, 0.026, 0.004, 0.006]], sg = female ? 0.9 : 1;
    put('shoe', sh.length, 14, (r, a) => { const q = sh[r]; return [s * 0.1 + Math.sin(a) * q[2] * sg, Math.max(0.004, q[1] + Math.cos(a) * q[3]), q[0] * sg, (a + PI) / (2 * PI), 1 - r / (sh.length - 1), [[O, 1]]]; });
    if (!female) tube('skin', [[s * 0.078, 1.637, -0.004, 0.003, 0.006, H], [s * 0.083, 1.63, -0.006, 0.009, 0.015, H], [s * 0.083, 1.61, -0.004, 0.008, 0.014, H], [s * 0.079, 1.588, 0.002, 0.006, 0.009, H], [s * 0.076, 1.58, 0.003, 0.001, 0.001, H]], 8);
  }
  if (female) { // pleated midi skirt on its own two bones
    const sk = [[1.045, 0.14, 0.104], [1.0, 0.158, 0.116], [0.92, 0.185, 0.142], [0.8, 0.205, 0.166], [0.66, 0.226, 0.19], [0.53, 0.246, 0.212], [0.42, 0.264, 0.232]];
    put('skirt', sk.length, 72, (r, a) => {
      const q = sk[r], p = 1 + 0.028 * Math.cos(a * 18) * ss(0, 3, r), x = Math.sin(a) * q[1] * p, L = ss(-0.1, 0.1, x), k = ss(0.98, 0.78, q[0]);
      return [x, q[0], Math.cos(a) * q[2] * p, (a + PI) / (2 * PI), 1 - r / (sk.length - 1), [[B.hips, 1 - k + 0.001], [B.skirtL, k * L], [B.skirtR, k * (1 - L)]]];
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx); geo.computeVertexNormals();
  const n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < seams.length; i += 2) { v.set(n.getX(seams[i]) + n.getX(seams[i + 1]), n.getY(seams[i]) + n.getY(seams[i + 1]), n.getZ(seams[i]) + n.getZ(seams[i + 1])).normalize(); for (const k of [seams[i], seams[i + 1]]) n.setXYZ(k, v.x, v.y, v.z); }
  return geo;
}

export function createCharacter(THREE, variant = 'female') {
  const female = variant !== 'male';
  const map = new THREE.CanvasTexture(paint(female)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ name: 'character-skin', map, roughness: 0.84, metalness: 0, side: THREE.DoubleSide });
  const geometry = buildGeometry(THREE, female), mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = J.map((j) => { const b = new THREE.Bone(); b.name = j[0]; return b; });
  J.forEach((j, i) => { const p = j[1] < 0 ? [0, 0, 0, 0, 0] : J[j[1]]; bones[i].position.set(j[2] - p[2], j[3] - p[3], j[4] - p[4]); if (j[1] >= 0) bones[j[1]].add(bones[i]); });
  mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'player-body';
  const group = new THREE.Group(); group.name = 'player-' + variant; group.add(mesh);
  const scale = female ? 0.93 : 1; group.scale.setScalar(scale);
  const b = (n) => bones[B[n]].rotation, hipsP = bones[0].position;
  let phase = 0, sit = 0, kneel = 0, spd = 0, t = 0, emote = '', et = 0;

  // state: speed m/s, sit 0/1, seiza bool, seatY metres above the feet
  function update(dt, state) {
    t += dt; spd += (state.speed - spd) * Math.min(1, dt * 10);
    sit += ((state.sit ? 1 : 0) - sit) * Math.min(1, dt * 7); kneel += ((state.sit && state.seiza ? 1 : 0) - kneel) * Math.min(1, dt * 7);
    phase = (phase + dt * spd / (1.02 + 0.3 * spd) * 2 * PI / scale) % (2 * PI);
    const k = ss(0.05, 1.3, spd) * (1 - sit), r = ss(2.2, 4.4, spd) * (1 - sit), sn = Math.sin(phase), cs = Math.cos(phase), idle = (1 - k) * (1 - sit), br = Math.sin(t * 1.5);
    const sThigh = lerp(-PI / 2 + 0.05, -PI / 2 + 0.12, kneel), sShin = lerp(PI / 2 - 0.06, 2.82, kneel);
    const A = k * (0.44 + 0.34 * r), leg = (T, o) => {
      const s = sn * o, c = Math.max(0, cs * o), th = -A * s - r * 0.16 - 0.02 * k, kn = k * (0.1 + (0.8 + 0.75 * r) * Math.pow(c, 1.4) + (s > 0 ? 0.12 * s : 0));
      const a = lerp(th, sThigh, sit), d = lerp(kn, sShin, sit);
      b('thigh' + T).x = a; b('shin' + T).x = d; b('foot' + T).x = lerp(clamp(-(th + kn) * 0.55 + (s < -0.4 ? 0.3 * k * -s : 0), -0.5, 0.6), lerp(0, 0.9, kneel), sit);
      b('thigh' + T).z = o * (0.02 * idle + 0.05 * sit); b('skirt' + T).x = lerp(th * 0.62, sThigh + 0.03, sit);
    };
    leg('L', 1); leg('R', -1);
    hipsP.y = lerp(0.95 + k * (0.016 + 0.016 * r) * Math.cos(phase * 2) - 0.018 * k - r * 0.03 + idle * br * 0.0015, state.seatY / scale + lerp(0.1, 0.17, kneel), sit);
    hipsP.x = idle * Math.sin(t * 0.45) * 0.008;
    b('hips').y = 0.09 * k * sn; b('hips').z = 0.03 * k * sn; b('hips').x = 0.03 * k + 0.1 * r;
    b('spine').x = 0.02 * k + 0.08 * r + sit * 0.03; b('spine').y = -0.1 * k * sn;
    b('chest').x = 0.02 * r + br * 0.012 * (1 - k); b('chest').y = -0.11 * k * sn - 0.06 * r * sn;
    b('head').x = -0.05 * k - 0.15 * r + Math.sin(t * 0.7) * 0.015 * (1 - k); b('head').y = (1 - k) * Math.sin(t * 0.33) * 0.14; b('head').z = sit * Math.sin(t * 0.5) * 0.03;
    const arm = (T, o) => {
      const s = sn * o; b('arm' + T).x = lerp(k * (0.36 + 0.42 * r) * s + 0.04 + br * 0.01 - r * 0.1, -0.42, sit); b('arm' + T).z = o * lerp(0.04 + 0.05 * r, 0.02, sit); b('arm' + T).y = 0;
      b('fore' + T).x = lerp(-0.14 - 0.16 * k - 1.15 * r - Math.max(0, -s) * 0.3 * k, -0.82, sit); b('fore' + T).z = o * -0.12 * sit; b('hand' + T).x = sit * -0.1; b('hand' + T).z = 0;
    };
    arm('L', 1); arm('R', -1);
    if (emote) {
      et += dt; const len = emote === 'bow' ? 1.9 : emote === 'wave' ? 2.2 : 1.1, e = ss(0, 0.28, et) * (1 - ss(len - 0.35, len, et));
      if (emote === 'wave') { b('armR').z = lerp(b('armR').z, -2.5, e); b('armR').x = lerp(b('armR').x, -0.15, e); b('foreR').x = lerp(b('foreR').x, -0.25, e); b('foreR').z = e * (0.25 + Math.sin(et * 10) * 0.38); b('head').z -= 0.08 * e; }
      else if (emote === 'bow') { b('spine').x += 0.42 * e; b('chest').x += 0.3 * e; b('head').x += 0.16 * e; b('armL').x -= 0.55 * e; b('armR').x -= 0.55 * e; b('hips').x += 0.06 * e; }
      else { b('armR').x = lerp(b('armR').x, -1.15, e); b('foreR').x = lerp(b('foreR').x, -0.5, e); b('spine').x += 0.08 * e; }
      if (et > len) emote = '';
    }
  }
  update(0, { speed: 0, sit: 0, seatY: 0.45 });
  return {
    group, mesh, variant, height: 1.79 * scale, update,
    play(n) { emote = n; et = 0; },
    get phase() { return phase; }, get sitAmount() { return sit; },
    dispose() { geometry.dispose(); material.dispose(); map.dispose(); mesh.skeleton.dispose(); }
  };
}
