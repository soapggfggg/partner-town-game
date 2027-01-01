// Interiors: cafe, two-storey school, one house. Plain Three.js, no external assets.
// Each building is authored in local space: floor centre = origin, front door on +Z.
// Static geometry is merged per building and material, with light baked into vertex colours.
const PI = Math.PI, TAU = PI * 2;
const DEF = {
  cafe: { x: -34, z: -20, w: 10, d: 8, h: 3.1, ry: PI / 2, doorW: 1.6, mw: 8, md: 7 },
  school: { x: 44, z: -26, w: 30, d: 14, h: 3.3, ry: 0, doorW: 2.4, mw: 24, md: 13 },
  house: { x: 34, z: 14, w: 9, d: 8, h: 2.7, ry: -PI / 2, doorW: 1.5, mw: 8, md: 7 }
};
// Atlas cells in a 512 px canvas: x, y, w, h
const CELL = {
  chalk: [0, 0, 512, 144], menu: [0, 144, 192, 128], tatami: [192, 144, 192, 96], rug: [384, 144, 128, 128],
  noren: [192, 240, 192, 64], clock: [384, 272, 64, 64], paper: [448, 272, 64, 64],
  poster0: [0, 272, 64, 88], poster1: [64, 272, 64, 88], poster2: [128, 272, 64, 88],
  art0: [192, 304, 96, 72], art1: [288, 304, 96, 72], weave: [384, 336, 128, 128],
  books: [0, 360, 192, 64], papers: [192, 376, 192, 96], view: [0, 424, 192, 88]
};

export function createInteriors(THREE, config, options) {
  const cfg = config || {}, opt = options || {};
  const qv = opt.tier || (typeof opt.quality === 'string' ? opt.quality : opt.quality && (opt.quality.tier || opt.quality.name)) || 'smooth';
  const pretty = /pretty|high|ultra/i.test(String(qv));
  let seed = 7291;
  const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const root = new THREE.Group(); root.name = 'interiors';
  const colliders = [], sitPoints = [], interactables = [], buildings = [], clocks = [], dustVols = [], lights = [], meshes = [];
  const textures = [], materials = [];
  const U = { time: { value: 0 }, fill: { value: pretty ? 0.3 : 0.38 } };

  // ---------- layout ----------
  const num = (...a) => a.find(v => typeof v === 'number' && isFinite(v));
  const find = id => {
    for (const p of [cfg.buildings, cfg.places, cfg.locations, cfg]) {
      if (!p) continue;
      const r = Array.isArray(p) ? p.find(b => b && (b.id === id || b.key === id || b.name === id)) : p[id];
      if (r && typeof r === 'object') return r;
    }
    return null;
  };
  const layout = (id, key) => {
    const d = DEF[id], c = find(key) || {}, o = (opt.layout && opt.layout[id]) || {};
    const p = c.position || c.pos || c, s = c.size || (Array.isArray(c) ? {} : c);
    return {
      x: num(o.x, p.x, p[0], d.x), z: num(o.z, p.z, p.length > 2 ? p[2] : p[1], d.z), y: num(o.y, 0) + 0.02,
      w: Math.max(d.mw, num(o.w, s.w, s.width, s[0], d.w)),
      d: Math.max(d.md, num(o.d, s.d, s.depth, s.length > 2 ? s[2] : s[1], d.d)),
      h: num(o.h, d.h), ry: num(o.ry, c.rotY, c.ry, c.rotationY, c.rotation, d.ry),
      door: { x: num(o.doorX, 0), w: num(o.doorW, d.doorW), h: num(o.doorH, 2.15) }
    };
  };

  // ---------- textures ----------
  const canvas = (s, draw) => {
    const c = document.createElement('canvas'); c.width = c.height = s;
    draw(c.getContext('2d'), s);
    const t = new THREE.CanvasTexture(c);
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace || 'srgb';
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = pretty ? 8 : 2;
    textures.push(t); return t;
  };
  const woodTex = canvas(512, (g, s) => {
    for (let r = 0; r < 8; r++) {
      const y = r * 64, l = 68 + R() * 12;
      g.save(); g.beginPath(); g.rect(0, y, s, 64); g.clip();
      g.fillStyle = 'hsl(' + (29 + R() * 6) + ',38%,' + l + '%)'; g.fillRect(0, y, s, 64);
      for (let i = 0; i < 34; i++) {
        const yy = y + R() * 64, a = 1 + R() * 4, f = 1 + Math.floor(R() * 3), ph = R() * TAU;
        g.strokeStyle = R() < 0.7 ? 'rgba(92,54,26,' + (0.06 + R() * 0.2) + ')' : 'rgba(255,232,196,.2)';
        g.lineWidth = 0.5 + R() * 1.8; g.beginPath();
        for (let x = 0; x <= s; x += 16) g.lineTo(x, yy + Math.sin(x / s * TAU * f + ph) * a);
        g.stroke();
      }
      if (R() < 0.6) {
        const kx = 40 + R() * 430, ky = y + 18 + R() * 28;
        for (let k = 5; k > 0; k--) { g.strokeStyle = 'rgba(80,44,20,.28)'; g.lineWidth = 1; g.beginPath(); g.ellipse(kx, ky, k * 3.2, k * 1.5, 0, 0, TAU); g.stroke(); }
      }
      const jx = R() * s; g.fillStyle = 'rgba(40,22,10,.75)'; g.fillRect(jx, y, 2, 64);
      g.fillRect(0, y, s, 2); g.fillStyle = 'rgba(255,240,214,.28)'; g.fillRect(0, y + 2, s, 1);
      g.restore();
    }
  });
  const matteTex = canvas(256, (g, s) => {
    g.fillStyle = '#ece9e3'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 150; i++) {
      const x = R() * s, y = R() * s, a = 8 + R() * 30, b = 2 + R() * 7, ro = R() * PI;
      g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(150,138,122,.07)';
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.beginPath(); g.ellipse(x + dx, y + dy, a, b, ro, 0, TAU); g.fill(); }
    }
    const im = g.getImageData(0, 0, s, s), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(im, 0, 0);
  });
  const FONT = '"Hiragino Maru Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",sans-serif';
  const atlas = canvas(512, g => {
    const cell = (n, fn) => { const c = CELL[n]; g.save(); g.beginPath(); g.rect(c[0], c[1], c[2], c[3]); g.clip(); g.translate(c[0], c[1]); fn(c[2], c[3]); g.restore(); };
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const text = (s, x, y, px, c, al) => { g.font = '600 ' + px + 'px ' + FONT; g.textAlign = al || 'left'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y); };
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    const flower = (x, y, r, c) => { for (let i = 0; i < 5; i++) dot(x + Math.cos(i * TAU / 5 - 1.57) * r, y + Math.sin(i * TAU / 5 - 1.57) * r, r * 0.72, c); dot(x, y, r * 0.35, '#e9a13b'); };
    const grad = (w, h, a) => { const q = g.createLinearGradient(0, 0, 0, h); a.forEach((c, i) => q.addColorStop(i / (a.length - 1), c)); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    cell('chalk', (w, h) => {
      grad(w, h, ['#2c4f42', '#355c4c', '#2a4a3e']);
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(225,240,228,.025)'; g.beginPath(); g.ellipse(R() * w, R() * h, 20 + R() * 60, 5 + R() * 14, R() - 0.5, 0, TAU); g.fill(); }
      text('今日のめあて', 24, 26, 20, '#ffe9a6'); text('春の町を歩いて、発見を書こう', 24, 56, 19, '#f3f4ea');
      text('3 × 4 = 12', 30, 92, 18, '#f3f4ea'); text('12 ÷ 3 = 4', 30, 120, 18, '#f7c6cf');
      g.strokeStyle = '#eef2e6'; g.lineWidth = 2; g.beginPath(); g.moveTo(190, 126); g.lineTo(250, 126); g.lineTo(220, 82); g.closePath(); g.stroke();
      g.beginPath(); g.arc(300, 104, 22, 0, TAU); g.moveTo(300, 104); g.lineTo(322, 104); g.stroke(); text('r', 308, 95, 13, '#ffe9a6');
      flower(375, 98, 9, 'rgba(247,186,202,.85)'); flower(402, 118, 7, 'rgba(247,206,216,.8)');
      g.beginPath(); g.moveTo(440, 8); g.lineTo(440, 136); g.stroke();
      text('四', 476, 22, 17, '#f3f4ea', 'center'); text('月', 476, 42, 17, '#f3f4ea', 'center'); text('七', 476, 62, 17, '#f3f4ea', 'center'); text('日', 476, 82, 17, '#f3f4ea', 'center'); text('日直 桜', 476, 116, 14, '#f7c6cf', 'center');
      for (let i = 0; i < 1300; i++) fill('rgba(44,79,66,.55)', R() * w, R() * h, 1, 1);
    });
    cell('menu', (w, h) => {
      fill('#2e2925', 0, 0, w, h); g.strokeStyle = '#b98a55'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
      text('本日のおすすめ', w / 2, 21, 16, '#ffdf9e', 'center');
      [['珈琲', '450'], ['抹茶ラテ', '520'], ['桜ロール', '480'], ['たまごサンド', '620']].forEach((a, i) => { text(a[0], 18, 45 + i * 21, 14, '#f5efe2'); text('¥' + a[1], w - 18, 45 + i * 21, 14, '#f2b9c2', 'right'); });
    });
    cell('tatami', (w, h) => {
      fill('#b9b47c', 0, 0, w, h);
      for (let x = 0; x < w; x += 2) fill('rgba(' + (R() < 0.5 ? '92,96,48' : '232,224,166') + ',' + (0.1 + R() * 0.2) + ')', x, 0, 1, h);
      for (let y = 0; y < h; y += 3) fill('rgba(88,84,40,.13)', 0, y, w, 1);
      for (const y of [0, h - 8]) { fill('#33473d', 0, y, w, 8); for (let x = 3; x < w; x += 8) fill('#8c8a55', x, y + 3, 3, 2); }
    });
    cell('rug', (w, h) => {
      fill('#8d3f3b', 0, 0, w, h); fill('#e3cfa8', 7, 7, w - 14, h - 14); fill('#38455f', 11, 11, w - 22, h - 22); fill('#a9544a', 23, 23, w - 46, h - 46);
      for (let i = 0; i < 7; i++) { const p = 17 + i * (w - 34) / 6; for (const q of [17, h - 17]) { dot(p, q, 3, '#e3cfa8'); dot(q, p, 3, '#e3cfa8'); } }
      g.strokeStyle = '#e3cfa8'; g.lineWidth = 1.5;
      for (let r = 8; r < 38; r += 9) { g.beginPath(); g.moveTo(w / 2, h / 2 - r); g.lineTo(w / 2 + r, h / 2); g.lineTo(w / 2, h / 2 + r); g.lineTo(w / 2 - r, h / 2); g.closePath(); g.stroke(); }
      for (let y = 0; y < h; y += 2) fill('rgba(20,10,10,.13)', 0, y, w, 1);
    });
    cell('noren', (w, h) => {
      grad(w, h, ['#2b3b62', '#34487a']); dot(w / 2, h / 2, 23, '#f2ead8'); text('珈琲', w / 2, h / 2 + 1, 19, '#2b3b62', 'center');
      flower(32, 38, 6, '#eac3cb'); flower(160, 26, 6, '#eac3cb');
      for (let y = 0; y < h; y += 2) fill('rgba(0,0,20,.1)', 0, y, w, 1);
    });
    cell('clock', (w, h) => {
      fill('#f7f3e8', 0, 0, w, h);
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12; text(String(i || 12), 32 + Math.sin(a) * 23, 32 - Math.cos(a) * 23, 9, '#2d2b2a', 'center'); }
    });
    cell('paper', (w, h) => {
      const q = g.createRadialGradient(32, 30, 4, 32, 32, 46); q.addColorStop(0, '#fff6e2'); q.addColorStop(1, '#f3d3a0'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(190,140,80,.13)'; g.beginPath(); const x = R() * w, y = R() * h; g.moveTo(x, y); g.lineTo(x + R() * 12 - 6, y + R() * 12 - 6); g.stroke(); }
    });
    [['#f0e3c4', '#3f6b58', '図書室', '本を読もう'], ['#f6cfd6', '#a3415a', '春の', '運動会'], ['#cfe0ea', '#2d4c70', '廊下は', '歩こう']].forEach((p, i) => cell('poster' + i, (w, h) => {
      fill(p[0], 0, 0, w, h); fill(p[1], 0, 0, w, 7); fill(p[1], 0, h - 7, w, 7);
      text(p[2], w / 2, 21, 15, p[1], 'center'); text(p[3], w / 2, 74, 11, p[1], 'center');
      if (i === 0) { fill('#3f6b58', 15, 36, 16, 24); fill('#c97b4a', 33, 36, 16, 24); } else if (i === 1) { flower(22, 46, 7, '#d9687f'); flower(44, 52, 6, '#fff'); } else { dot(32, 38, 5, p[1]); fill(p[1], 29, 43, 6, 12); fill(p[1], 24, 54, 5, 7); fill(p[1], 35, 54, 5, 7); }
    }));
    cell('art0', (w, h) => {
      grad(w, h, ['#f5d6c2', '#f7e7d2', '#a9c2c9']); dot(72, 17, 7, '#d8604c');
      g.fillStyle = '#56708f'; g.beginPath(); g.moveTo(4, 60); g.lineTo(40, 20); g.lineTo(52, 20); g.lineTo(92, 60); g.fill();
      g.fillStyle = '#fbf6ee'; g.beginPath(); g.moveTo(31, 30); g.lineTo(40, 20); g.lineTo(52, 20); g.lineTo(62, 30); g.lineTo(53, 27); g.lineTo(46, 34); g.lineTo(39, 27); g.fill(); fill('#54705c', 0, 60, w, 12);
    });
    cell('art1', (w, h) => {
      fill('#efe6d2', 0, 0, w, h); g.strokeStyle = '#513a30'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 62); g.quadraticCurveTo(40, 52, 88, 14); g.moveTo(42, 46); g.quadraticCurveTo(44, 28, 30, 14); g.stroke();
      for (const p of [[30, 15], [44, 32], [58, 38], [76, 22], [86, 15], [20, 56], [66, 27]]) flower(p[0], p[1], 4, '#e59bac');
    });
    cell('weave', (w, h) => { fill('#f4f1ea', 0, 0, w, h); for (let i = 0; i < w; i += 2) { fill('rgba(120,110,100,.09)', i, 0, 1, h); fill('rgba(120,110,100,.09)', 0, i, w, 1); } });
    cell('books', (w, h) => {
      fill('#2c211a', 0, 0, w, h);
      for (let x = 1; x < w;) { const b = 6 + R() * 8, t = R() * 16; fill('hsl(' + [8, 28, 42, 150, 205, 340][Math.floor(R() * 6)] + ',' + (22 + R() * 25) + '%,' + (34 + R() * 34) + '%)', x, t, b - 1, h); fill('rgba(255,240,200,.65)', x + 1, t + 9, b - 3, 2); fill('rgba(255,240,200,.45)', x + 1, h - 12, b - 3, 5); x += b; }
    });
    cell('papers', (w, h) => { fill('#b58f63', 0, 0, w, h); ['春', '夢', '花', '友'].forEach((s, i) => { fill('#f8f5ec', 5 + i * 47, 6, 41, 84); text(s, 25 + i * 47, 42, 32, '#242020', 'center'); fill('#c8473d', 37 + i * 47, 76, 6, 6); }); });
    cell('view', (w, h) => {
      grad(w, h, ['#bfdcf0', '#e6f0f3', '#fff0e2']);
      for (let i = 0; i < 28; i++) dot(R() * w, 62 + R() * 26, 9 + R() * 12, 'rgba(112,142,112,.22)');
      for (let i = 0; i < 44; i++) dot(R() * w, 36 + R() * 46, 3 + R() * 9, 'rgba(246,186,202,.3)');
    });
  });
  const dotTex = canvas(32, g => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); });

  // ---------- materials ----------
  const std = (kind, p) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, p));
    const ex = kind === 'matte' || kind === 'cloth';
    m.customProgramCacheKey = () => 'interior-' + kind;
    m.onBeforeCompile = s => {
      s.uniforms.uT = U.time; s.uniforms.uFill = U.fill;
      if (ex) s.vertexShader = `attribute float aX;
varying float vX;
uniform float uT;
` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vX = aX;
` + (kind === 'cloth' ? `float ph = position.x * 1.7 + position.z * 1.3;
transformed.x += sin(uT * 1.1 + ph) * aX * 0.6;
transformed.z += (sin(uT * 1.5 + ph) + 0.4 * sin(uT * 2.7 + ph * 2.0)) * aX * 0.7;
` : ''));
      s.fragmentShader = `uniform float uFill;
` + (ex ? `varying float vX;
` : '') + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uFill;
` + (kind === 'matte' ? `roughnessFactor = mix(roughnessFactor, 0.34, vX);
metalnessFactor = mix(metalnessFactor, 0.55, vX);
` : ''));
    };
    materials.push(m); return m;
  };
  const bump = (t, k) => pretty ? { bumpMap: t, bumpScale: k } : {};
  const MAT = {
    wood: std('wood', Object.assign({ map: woodTex, roughness: 0.76 }, bump(woodTex, 0.5))),
    matte: std('matte', Object.assign({ map: matteTex, roughness: 0.88 }, bump(matteTex, 0.35))),
    art: std('art', { map: atlas, roughness: 0.9 }),
    cloth: std('cloth', { map: atlas, roughness: 0.95, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0xdff0f2, transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide })
  };
  materials.push(MAT.glow, MAT.glass);

  // ---------- builder ----------
  const V = THREE.Vector3, _v = new V(), _n = new V(), _one = new V(1, 1, 1), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _c = new THREE.Color();
  let B = null, F = new THREE.Matrix4();
  const at = (x, y, z, ry, fn) => { const old = F; F = old.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); F = old; };
  const put = (m, g, x, y, z, hex, o = {}) => {
    const b = B.bins[m] || (B.bins[m] = { p: [], n: [], u: [], c: [], x: [], i: [] });
    _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    _m.compose(_v.set(x, y, z), _q, _one).premultiply(F);
    _c.set(hex);
    const k = (o.k || 1) * (m === 'wood' ? 0.94 + R() * 0.12 : 1);
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, G = g.parameters || {};
    const name = o.cell || (m === 'cloth' ? 'weave' : m === 'glow' || m === 'art' ? 'paper' : ''), c = CELL[name];
    const flat = !c && G.width !== undefined, base = b.p.length / 3, S = m === 'wood' ? 2 : 1.4, ox = R(), oy = R();
    const gw = G.width || 0, gh = G.height || 0, gd = G.depth || 0;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let u = T.getX(i), v = T.getY(i);
      if (c) {
        u = (o.u0 || 0) + u * ((o.u1 || 1) - (o.u0 || 0));
        u = (c[0] + 1.5 + u * (c[2] - 3)) / 512; v = 1 - (c[1] + 1.5 + (1 - v) * (c[3] - 3)) / 512;
      } else if (flat) { // metre-scaled projection, grain on the long side
        let a, d, la, ld;
        if (Math.abs(nx) > 0.5) { a = pz; d = py; la = gd; ld = gh; } else if (Math.abs(ny) > 0.5) { a = px; d = pz; la = gw; ld = gd; } else { a = px; d = py; la = gw; ld = gh; }
        if (m === 'wood' && ld > la) { const t = a; a = d; d = t; }
        u = a / S + ox; v = d / S + oy;
      }
      _v.set(px, py, pz).applyMatrix4(_m); _n.set(nx, ny, nz).transformDirection(_m);
      b.p.push(_v.x, _v.y, _v.z); b.n.push(_n.x, _n.y, _n.z); b.u.push(u, v); b.c.push(_c.r * k, _c.g * k, _c.b * k);
      const w = o.sway || 0;
      b.x.push(o.metal ? 1 : w > 0 ? w * (0.5 - py / gh) : w < 0 ? -w * Math.max(0, py / gh) : 0);
    }
    for (let i = 0; i < g.index.count; i++) b.i.push(base + g.index.getX(i));
  };
  const boxes = new Map();
  const bx = (m, w, h, d, x, y, z, hex, o = {}) => { // y = bottom unless o.c
    const s = o.sg, key = w + '|' + h + '|' + d + '|' + (s || '');
    let g = boxes.get(key);
    if (!g) boxes.set(key, g = s ? new THREE.BoxGeometry(w, h, d, Math.ceil(w), 3, Math.ceil(d)) : new THREE.BoxGeometry(w, h, d));
    put(m, g, x, o.c ? y : y + h / 2, z, hex, o);
  };
  const pl = (m, w, h, x, y, z, hex, o = {}) => put(m, new THREE.PlaneGeometry(w, h, o.sg ? Math.ceil(w) : 1, o.sg ? Math.ceil(h * 1.3) : 1), x, y, z, hex, o);
  const cy = (m, a, b, h, x, y, z, hex, o = {}) => put(m, new THREE.CylinderGeometry(a, b, h, o.n || 10), x, o.c ? y : y + h / 2, z, hex, o);
  const sp = (m, r, x, y, z, hex, o = {}) => { const g = new THREE.SphereGeometry(r, 12, 8); if (o.s) g.scale(o.s[0], o.s[1], o.s[2]); put(m, g, x, y, z, hex, o); };
  const lathe = (m, pts, x, y, z, hex, k = 1, o = {}) => put(m, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0] * k, p[1] * k)), o.n || 12), x, y, z, hex, o);
  const wp = (x, y, z) => { const v = new V(x, y, z).applyMatrix4(F).applyMatrix4(B.m); return { x: v.x, y: v.y, z: v.z }; };
  const yaw = r => { const v = new V(Math.sin(r), 0, Math.cos(r)).transformDirection(F).transformDirection(B.m); return Math.atan2(v.x, v.z); };
  const coll = (x, z, w, d, y0, y1, kind) => {
    const c = { type: 'box', kind: kind || 'furniture', building: B.id, minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = wp(x + a * w / 2, 0, z + b * d / 2); c.minX = Math.min(c.minX, p.x); c.maxX = Math.max(c.maxX, p.x); c.minZ = Math.min(c.minZ, p.z); c.maxZ = Math.max(c.maxZ, p.z); }
    c.minY = wp(0, y0, 0).y; c.maxY = wp(0, y1, 0).y;
    c.x = (c.minX + c.maxX) / 2; c.z = (c.minZ + c.maxZ) / 2; c.w = c.maxX - c.minX; c.d = c.maxZ - c.minZ;
    colliders.push(c);
  };
  const sit = (kind, x, y, z, r) => { const p = wp(x, y, z); sitPoints.push({ id: B.id + '-seat-' + sitPoints.length, building: B.id, kind, x: p.x, y: p.y, z: p.z, rotY: yaw(r) }); };
  const act = (type, label, labelJa, x, y, z, radius, extra) => { const p = wp(x, y, z); interactables.push(Object.assign({ id: B.id + '-' + type + '-' + interactables.length, type, building: B.id, label, labelJa, x: p.x, y: p.y, z: p.z, radius }, extra)); };
  const lamp = (x, y, z, p, k, cool) => { const v = new V(x, y, z).applyMatrix4(F), f = Math.floor(v.y / B.H) * B.H; B.lamps.push([v.x, v.y, v.z, p, k, f - 0.15, f + B.H + 0.05, cool ? 0.93 : 1, cool ? 0.97 : 0.86, cool ? 1 : 0.64]); };
  const begin = (id, key) => {
    const L = layout(id, key), g = new THREE.Group(); g.name = 'interior-' + id;
    g.position.set(L.x, L.y, L.z); g.rotation.y = L.ry; g.updateMatrix(); root.add(g);
    B = { id, L, g, m: g.matrix.clone(), inv: g.matrix.clone().invert(), hw: L.w / 2 - 0.28, hd: L.d / 2 - 0.28, H: L.h, bins: {}, lamps: [], surfs: [], amb: 0.46, range: L.w / 2 + (pretty ? 46 : 30), on: true };
    buildings.push(B);
  };
  // Bake lamp falloff, bounce tint and contact shading into vertex colours
  const toGeo = (b, name) => {
    if (name !== 'glow' && name !== 'glass') for (let i = 0; i < b.p.length; i += 3) {
      const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2], nx = b.n[i], ny = b.n[i + 1], nz = b.n[i + 2];
      const a = B.amb * (0.86 + 0.14 * ny); let r = a * 0.97, g = a * 0.97, l = a * 1.03;
      for (const q of B.lamps) {
        if (y < q[5] || y > q[6]) continue;
        const dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const f = q[3] * Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.sqrt(d2) * 0.72 + 0.28) / (1 + d2 * q[4]);
        r += f * q[7]; g += f * q[8]; l += f * q[9];
      }
      const fy = y - Math.floor((y + 0.06) / B.H) * B.H; let s = 1;
      if (ny > 0.7 && fy < 0.12) s = 1 - 0.4 * Math.exp(-Math.max(0, Math.min(B.hw - Math.abs(x), B.hd - Math.abs(z))) * 2);
      else if (Math.abs(ny) < 0.3) s = 1 - 0.3 * Math.exp(-Math.max(0, fy) * 3);
      else if (ny < -0.7) s = 0.84;
      b.c[i] *= Math.min(1.5, r) * s; b.c[i + 1] *= Math.min(1.45, g) * s; b.c[i + 2] *= Math.min(1.4, l) * s;
    }
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    A('position', b.p, 3); A('normal', b.n, 3); A('uv', b.u, 2); A('color', b.c, 3);
    if (name === 'matte' || name === 'cloth') A('aX', b.x, 1);
    g.setIndex(new THREE.BufferAttribute(b.p.length / 3 > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i), 1));
    g.computeBoundingSphere(); return g;
  };
  const addMesh = (geo, name, parent) => {
    const m = new THREE.Mesh(geo, MAT[name]); m.name = parent.name + '-' + name;
    m.receiveShadow = opt.receiveShadow !== false && name !== 'glow' && name !== 'glass'; m.castShadow = false;
    parent.add(m); meshes.push(m); return m;
  };
  const finish = () => { for (const n in B.bins) { const m = addMesh(toGeo(B.bins[n], n), n, B.g); m.matrixAutoUpdate = false; } B.bins = null; };

  // ---------- shared parts ----------
  const DARK = 0x6b432b, MID = 0xb07a4c, PALE = 0xe2bd8c, STEEL = 0xb9bec2, CREAM = 0xf3e7d0;
  const floor = (m, x0, x1, z0, z1, y, hex, up = 1) => pl(m, x1 - x0, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, hex, { rx: -PI / 2 * up, sg: 1 });
  const surf = (x0, x1, z0, z1, a, b) => B.surfs.push([x0, x1, z0, z1, a, b === undefined ? a : b]);
  const wall = (x, y, z, ry, w, h, hex, wain, wc) => at(x, y, z, ry, () => {
    pl('matte', w, h, 0, h / 2, 0, hex, { sg: 1 });
    if (wain) { bx('wood', w, wain, 0.03, 0, 0, 0.015, wc, { sg: 1 }); bx('wood', w, 0.05, 0.06, 0, wain, 0.03, DARK); }
    bx('wood', w, 0.1, 0.05, 0, 0, 0.03, DARK);
  });
  const room = (y, h, hex, wain, wc, door) => {
    const { hw, hd } = B;
    wall(0, y, -hd, 0, 2 * hw, h, hex, wain, wc); wall(-hw, y, 0, PI / 2, 2 * hd, h, hex, wain, wc); wall(hw, y, 0, -PI / 2, 2 * hd, h, hex, wain, wc);
    if (!door) return wall(0, y, hd, PI, 2 * hw, h, hex, wain, wc);
    const a = door.x - door.w / 2, b = door.x + door.w / 2;
    wall((a - hw) / 2, y, hd, PI, a + hw, h, hex, wain, wc); wall((b + hw) / 2, y, hd, PI, hw - b, h, hex, wain, wc);
    at(door.x, y, hd, PI, () => { pl('matte', door.w, h - door.h, 0, (h + door.h) / 2, 0, hex); for (const s of [-1, 1]) bx('wood', 0.1, door.h, 0.14, s * door.w / 2, 0, 0.03, DARK); bx('wood', door.w + 0.2, 0.12, 0.16, 0, door.h, 0.03, DARK); });
  };
  const shell = (h, door) => {
    if (opt.wallColliders === false) return;
    const { hw, hd } = B, a = door.x - door.w / 2, b = door.x + door.w / 2, t = 0.2;
    coll(0, -hd - 0.1, 2 * hw, t, 0, h, 'wall'); coll(-hw - 0.1, 0, t, 2 * hd, 0, h, 'wall'); coll(hw + 0.1, 0, t, 2 * hd, 0, h, 'wall');
    coll((a - hw) / 2, hd + 0.1, a + hw, t, 0, h, 'wall'); coll((b + hw) / 2, hd + 0.1, hw - b, t, 0, h, 'wall');
  };
  const curtain = (x, y, z, w, h, hex, amp, o = {}) => {
    const g = new THREE.PlaneGeometry(w, h, o.cell ? 6 : 14, 5), p = g.attributes.position, f = o.cell ? 9 : 42, a = o.cell ? 0.012 : 0.032;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * f) * a * (1.3 - p.getY(i) / h));
    g.computeVertexNormals(); put('cloth', g, x, y - h / 2, z, hex, Object.assign({ sway: amp }, o));
  };
  const win = (x, y, z, ry, w, h, cell, curt, hex = MID) => at(x, y, z, ry, () => {
    pl('glow', w, h, 0, 0, 0.045, 0xffffff, { cell, k: cell === 'view' ? 1.1 : 1.25 });
    for (const s of [-1, 1]) { bx('wood', 0.07, h + 0.14, 0.1, s * (w / 2 + 0.03), 0, 0.05, hex, { c: 1 }); bx('wood', w, 0.07, 0.1, 0, s * (h / 2 + 0.03), 0.05, hex, { c: 1 }); }
    bx('wood', w + 0.24, 0.04, 0.18, 0, -h / 2 - 0.1, 0.08, hex);
    if (cell === 'paper') {
      const nx = Math.max(2, Math.round(w / 0.32)), ny = Math.max(2, Math.round(h / 0.38));
      for (let i = 1; i < nx; i++) bx('wood', 0.02, h, 0.025, -w / 2 + i * w / nx, 0, 0.06, hex, { c: 1 });
      for (let i = 1; i < ny; i++) bx('wood', w, 0.02, 0.025, 0, -h / 2 + i * h / ny, 0.06, hex, { c: 1 });
    } else { bx('wood', 0.05, h, 0.06, 0, 0, 0.06, hex, { c: 1 }); bx('wood', w, 0.03, 0.05, 0, h * 0.2, 0.06, hex, { c: 1 }); }
    if (curt) {
      cy('matte', 0.014, 0.014, w + 0.5, 0, h / 2 + 0.17, 0.16, STEEL, { rz: PI / 2, c: 1, metal: 1, n: 6 });
      for (const s of [-1, 1]) curtain(s * (w / 2 - 0.08), h / 2 + 0.16, 0.16, w * 0.24, h + 0.32, curt, 0.05);
    }
    lamp(0, 0, 0.7, 0.34, 0.45, cell === 'view');
  });
  const plant = (x, y, z, k, pot = 0xa9684c) => {
    lathe('matte', [[0, 0], [0.1, 0], [0.15, 0.24], [0.17, 0.25], [0.17, 0.29], [0.14, 0.29], [0.13, 0.25], [0, 0.25]], x, y, z, pot, k);
    for (let i = 0; i < 11; i++) {
      const w = (0.11 + R() * 0.07) * k, h = (0.4 + R() * 0.4) * k, b = 0.25 + R() * 0.5, g = new THREE.PlaneGeometry(w, h, 2, 4), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const t = p.getY(j) / h + 0.5, xx = p.getX(j) * Math.sin(PI * (0.1 + 0.88 * t)); p.setXYZ(j, xx, t * h * (1 - b * 0.35 * t), b * h * t * t + Math.abs(xx) * 0.4); }
      g.computeVertexNormals(); put('cloth', g, x, y + 0.24 * k, z, [0x587f45, 0x6e9650, 0x426b41][i % 3], { ry: i * 2.4, rx: 0.1 + R() * 0.2, sway: -0.018 });
    }
  };
  const cup = (x, y, z, hex, k = 1) => lathe('matte', [[0, 0], [0.025, 0], [0.04, 0.03], [0.042, 0.07], [0.036, 0.07], [0.032, 0.03], [0, 0.015]], x, y, z, hex, k, { n: 9 });
  const pendant = (x, z, y, hex, p = 1.1) => {
    const H = B.H; cy('matte', 0.008, 0.008, H - y - 0.24, x, y + 0.24, z, 0x2a2522, { n: 5 });
    lathe('matte', [[0.04, 0.2], [0.2, 0.03], [0.23, 0], [0.24, 0.01], [0.21, 0.07], [0.06, 0.24], [0, 0.27]], x, y, z, hex, 1, { n: 16 });
    sp('glow', 0.075, x, y + 0.07, z, 0xffe2ae, { k: 1.9 }); lamp(x, y - 0.06, z, p, 0.4);
  };
  const clock = (x, y, z, ry, r) => at(x, y, z, ry, () => {
    cy('matte', r * 1.1, r * 1.1, 0.05, 0, 0, 0.025, 0x4a4440, { rx: PI / 2, c: 1, n: 24, metal: 1 });
    put('art', new THREE.CircleGeometry(r, 24), 0, 0, 0.053, 0xffffff, { cell: 'clock' });
    clocks.push(B.m.clone().multiply(F).multiply(new THREE.Matrix4().makeScale(r, r, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.056)));
  });
  const framed = (cell, w, h, x, y, z, ry, hex = DARK) => at(x, y, z, ry, () => { bx('wood', w + 0.08, h + 0.08, 0.03, 0, 0, 0.02, hex, { c: 1 }); pl('art', w, h, 0, 0, 0.038, 0xffffff, { cell }); });
  const shelf = (w, x, y, z, ry, fn) => at(x, y, z, ry, () => { bx('wood', w, 0.04, 0.26, 0, 0, 0.14, MID); for (const s of [-1, 1]) bx('matte', 0.025, 0.16, 0.2, s * (w / 2 - 0.15), -0.16, 0.11, 0x35302d, { metal: 1 }); fn(0.04); });
  const books = (w, x, y, z, h = 0.24) => { bx('wood', w, h * 0.96, 0.14, x, y, z, DARK); pl('art', w, h, x, y + h / 2, z + 0.072, 0xffffff, { cell: 'books' }); };
  const dust = (x, y, z, w, h, d, n) => dustVols.push([B.m, x, y, z, w, h, d, n]);

  // ---------- cafe ----------
  begin('cafe', 'cafe');
  const cafe = B; let fan;
  {
    const { hw, hd, H } = B, door = B.L.door;
    floor('wood', -hw, hw, -hd, hd, 0, 0xb98558); floor('matte', -hw, hw, -hd, hd, H, 0xf1e3cb, -1); surf(-hw, hw, -hd, hd, 0);
    room(0, H, 0xf0dfc2, 0.95, 0x9b6a45, door); shell(H, door);
    for (let i = -2; i <= 2; i++) bx('wood', 0.14, 0.16, 2 * hd, i * hw * 0.42, H - 0.16, 0, DARK);
    // counter with ribbed front
    const cz = -hd + 1.75, xa = -hw + 0.1, xb = hw - 2.7, cw = xb - xa, cx = (xa + xb) / 2;
    bx('wood', cw, 0.94, 0.58, cx, 0, cz, 0xa4704a); bx('wood', cw + 0.1, 0.06, 0.74, cx, 0.94, cz, 0x7a4c30);
    for (let x = xa + 0.1; x < xb; x += 0.2) bx('wood', 0.07, 0.8, 0.03, x, 0.09, cz + 0.3, PALE);
    bx('matte', cw, 0.08, 0.04, cx, 0, cz + 0.3, 0x2b2522); coll(cx, cz, cw + 0.1, 0.74, 0, 1.1);
    // espresso machine
    at(xa + 1, 1, cz, 0, () => {
      bx('matte', 0.8, 0.07, 0.46, 0, 0.03, 0, 0x2d2a2a, { metal: 1 }); bx('matte', 0.76, 0.3, 0.2, 0, 0.1, 0.1, STEEL, { metal: 1 });
      bx('matte', 0.84, 0.14, 0.48, 0, 0.38, 0, 0xa23f38); bx('matte', 0.86, 0.02, 0.5, 0, 0.52, 0, STEEL, { metal: 1 });
      for (const s of [-1, 1]) {
        cy('matte', 0.05, 0.05, 0.07, s * 0.2, 0.31, -0.1, STEEL, { metal: 1 }); cy('wood', 0.016, 0.02, 0.17, s * 0.2, 0.32, -0.23, DARK, { rx: PI / 2, c: 1, n: 7 });
        cup(s * 0.2, 0.1, -0.1, 0xfbf6ec); cy('matte', 0.008, 0.008, 0.24, s * 0.37, 0.14, -0.18, STEEL, { metal: 1, rx: 0.25, n: 6 });
      }
      for (let i = 0; i < 12; i++) cup(-0.33 + (i % 6) * 0.13, 0.54, i < 6 ? -0.1 : 0.06, [0xfbf6ec, 0xe7c9bd, 0x9fb6b4][i % 3]);
      pl('glow', 0.24, 0.05, 0, 0.45, 0.245, 0xffd18a, { k: 1.4 });
    });
    // grinder, till
    cy('matte', 0.08, 0.1, 0.26, xa + 1.75, 1, cz - 0.05, 0x34302f, { metal: 1 }); cy('matte', 0.11, 0.05, 0.18, xa + 1.75, 1.26, cz - 0.05, 0x8b6a4c);
    bx('wood', 0.3, 0.1, 0.28, cx + 0.45, 1, cz, DARK); bx('matte', 0.28, 0.2, 0.03, cx + 0.45, 1.09, cz, 0x292a2e, { rx: 0.3 });
    // pastry case
    at(xb - 0.7, 1, cz, 0, () => {
      bx('wood', 1.2, 0.05, 0.5, 0, 0, 0, DARK); bx('wood', 1.2, 0.035, 0.5, 0, 0.45, 0, DARK); bx('matte', 1.12, 0.015, 0.4, 0, 0.24, 0, 0xe8e3da);
      bx('glass', 1.16, 0.4, 0.46, 0, 0.05, 0, 0xffffff);
      for (const s of [-1, 1]) for (const t of [-1, 1]) bx('matte', 0.02, 0.4, 0.02, s * 0.58, 0.05, t * 0.23, 0xc59a5b, { metal: 1 });
      const cro = new THREE.TorusGeometry(0.05, 0.026, 6, 9, PI * 1.15);
      for (let i = 0; i < 12; i++) {
        const x = -0.46 + (i % 6) * 0.18, z = i < 6 ? 0.1 : -0.1;
        put('matte', cro, x, 0.08, z, 0xc88443, { rx: -PI / 2 });
        if (i % 2) { cy('matte', 0.055, 0.055, 0.07, x, 0.255, z, 0xf0bcc4); sp('matte', 0.02, x, 0.335, z, 0xc14b4f); } else { cy('matte', 0.06, 0.045, 0.05, x, 0.255, z, 0x9b6236); sp('matte', 0.055, x, 0.31, z, 0xd69a58, { s: [1, 0.6, 1] }); }
      }
      bx('glow', 1.05, 0.015, 0.03, 0, 0.432, 0.18, 0xffe4b5, { k: 1.5 });
    });
    // back bar
    bx('wood', cw, 0.88, 0.42, cx, 0, -hd + 0.25, 0x86583a); bx('wood', cw, 0.05, 0.48, cx, 0.88, -hd + 0.27, PALE); coll(cx, -hd + 0.25, cw, 0.48, 0, 1);
    for (let r = 0; r < 2; r++) shelf(1.9, xa + 1.1, 1.42 + r * 0.48, -hd, 0, y => { for (let i = 0; i < 8; i++) if ((i + r) % 3) cup(-0.8 + i * 0.22, y, 0.14, [0xf7f1e4, 0xc98f7c, 0x7f9fa3][i % 3], 1.25); else cy('matte', 0.05, 0.055, 0.19, -0.8 + i * 0.22, y, 0.14, [0x5a3a28, 0x667c56][i % 2]); });
    framed('menu', 1.65, 1.05, cx + 1.05, 1.95, -hd, 0, MID);
    for (let i = 0; i < 3; i++) pendant(xa + cw * (i + 0.5) / 3, cz + 0.1, 2.05, [0x3e5a55, 0x8f4a3b, 0x3e5a55][i], 0.95);
    pendant(-hw * 0.5, hd * 0.42, 2.15, 0xd9b27c); pendant(hw * 0.5, hd * 0.42, 2.15, 0xd9b27c);
    // staff doorway noren on the back wall
    at(hw - 1.1, 0, -hd, 0, () => { bx('wood', 1.3, 2.1, 0.04, 0, 0, 0.02, 0x3a271c); for (const s of [-1, 1]) bx('wood', 0.1, 2.15, 0.12, s * 0.66, 0, 0.06, MID); bx('wood', 1.42, 0.1, 0.14, 0, 2.12, 0.07, MID); });
    const noren = (x, y, z, w, h, ry) => at(x, y, z, ry, () => { cy('wood', 0.018, 0.018, w + 0.16, 0, 0, 0, PALE, { rz: PI / 2, c: 1, n: 7 }); for (let i = 0; i < 3; i++) curtain((i - 1) * w / 3, 0, 0.01, w / 3 - 0.02, h, 0xffffff, 0.045, { cell: 'noren', u0: i / 3, u1: (i + 1) / 3 }); });
    noren(hw - 1.1, 2.08, -hd + 0.18, 1.2, 0.75, 0); noren(door.x, 2.1, hd - 0.2, door.w, 0.42, PI);
    pl('art', 2.5, 2, 0.2, 0.014, 0.6, 0xffffff, { cell: 'rug', rx: -PI / 2, sg: 1 });
    // side windows, shelves, art
    win(-hw, 1.72, 0.4, PI / 2, 1.5, 1.15, 'paper', 0); win(hw, 1.72, -0.8, -PI / 2, 1.5, 1.15, 'paper', 0);
    shelf(1.3, -hw, 1.6, 2.15, PI / 2, y => { books(0.62, -0.28, y, 0.13); plant(0.35, y, 0.14, 0.42, 0xe8dcc8); });
    shelf(1.3, -hw, 2.15, 2.15, PI / 2, y => { plant(-0.4, y, 0.14, 0.4, 0x6f8b88); books(0.5, 0.25, y, 0.13, 0.2); });
    framed('art0', 0.78, 0.58, hw, 1.85, 1, -PI / 2); framed('art1', 0.78, 0.58, hw, 1.85, 2.05, -PI / 2); clock(hw, 2.55, 1.5, -PI / 2, 0.17);
    plant(hw - 0.35, 0, -hd + 2.5, 1.35); plant(-hw + 0.35, 0, cz + 0.85, 1.25, 0x5b6f73);
    // window bars and stools: seats guaranteed to match geometry
    for (const s of [-1, 1]) {
      const a = s > 0 ? door.x + door.w / 2 + 0.2 : -hw, b = s > 0 ? hw : door.x - door.w / 2 - 0.2, w = b - a, x = (a + b) / 2;
      if (w < 1.2) continue;
      win(x, 1.72, hd, PI, w * 0.72, 1.05, 'paper', 0);
      bx('wood', w, 0.06, 0.42, x, 0.98, hd - 0.22, PALE); for (const t of [-1, 1]) bx('wood', 0.07, 0.98, 0.34, x + t * (w / 2 - 0.1), 0, hd - 0.2, DARK); coll(x, hd - 0.22, w, 0.42, 0, 1.05);
      const n = Math.max(1, Math.floor(w / 0.95));
      for (let i = 0; i < n; i++) {
        const sx = a + w * (i + 0.5) / n, sz = hd - 0.82;
        cy('wood', 0.18, 0.17, 0.05, sx, 0.66, sz, MID, { n: 16 }); cy('matte', 0.165, 0.18, 0.03, sx, 0.71, sz, 0x9c4f46, { n: 16 });
        for (let j = 0; j < 4; j++) bx('matte', 0.025, 0.67, 0.025, sx + (j & 1 ? 0.12 : -0.12), 0, sz + (j & 2 ? 0.12 : -0.12), 0x3a3533, { metal: 1 });
        for (const t of [-1, 1]) bx('matte', 0.24, 0.02, 0.02, sx, 0.24, sz + t * 0.12, 0x3a3533, { metal: 1 });
        sit('cafe', sx, 0.74, sz, 0); cup(sx + 0.1, 1.04, hd - 0.28, 0xfbf6ec, 1.1);
      }
    }
    for (const t of opt.cafeTables || []) for (const s of [-1, 1]) { const o = t.seatOffset || 0.75; sitPoints.push({ id: 'cafe-seat-' + sitPoints.length, building: 'cafe', kind: 'cafe', x: t.x + s * o, y: (t.y || 0) + 0.47, z: t.z, rotY: -s * PI / 2 }); }
    act('order', 'Order coffee', '注文する', cx, 1, cz + 0.8, 1.6); act('pastry', 'Choose a pastry', 'ケーキを選ぶ', xb - 0.7, 1, cz + 0.8, 1.2); act('read', 'Read the menu', 'メニューを見る', cx + 1.05, 1.5, cz + 0.9, 1.5);
    dust(-hw + 1.2, 1.5, 0.4, 2, 2, 2, 3); dust(hw - 1.2, 1.5, -0.6, 2, 2, 2, 3);
    finish();
    // ceiling fan: own mesh, same wood material
    const keep = B; B = Object.assign({}, keep, { bins: {}, lamps: [[0, -1.4, 0, 0.5, 0.2, -9, 9, 1, 0.88, 0.7]], amb: 0.6 });
    cy('wood', 0.02, 0.02, 0.36, 0, 0, 0, DARK, { n: 6 }); cy('wood', 0.12, 0.09, 0.13, 0, -0.06, 0, DARK, { n: 14 });
    for (let i = 0; i < 4; i++) at(0, 0, 0, i * PI / 2, () => bx('wood', 0.72, 0.016, 0.15, 0.48, 0, 0, MID, { c: 1, rx: 0.2 }));
    fan = addMesh(toGeo(B.bins.wood, 'wood'), 'wood', keep.g); fan.name = 'cafe-fan'; fan.position.set(0, H - 0.5, 0.35); B = keep;
  }

  // ---------- school ----------
  begin('school', 'school');
  const school = B;
  {
    const { hw, hd, H } = B, door = B.L.door, hh = 4, zc = hd - 3.3, sz = zc - 1, run = 0.3, ez = sz - 16 * run, sx = 1.05, WALL = 0xf2ecdd, WN = 0xd3a877;
    const ceilY = H - 0.14, slabs = [[-hw, sx, -hd, hd], [hh, hw, -hd, hd], [sx, hh, -hd, ez], [sx, hh, sz, hd]];
    floor('wood', -hw, hw, -hd, hd, 0, 0xcf9d68); surf(-hw, hw, -hd, hd, 0); floor('matte', -hw, hw, -hd, hd, 2 * H - 0.1, 0xf6f2e8, -1);
    for (const r of slabs) { floor('wood', r[0], r[1], r[2], r[3], H, 0xcf9d68); floor('matte', r[0], r[1], r[2], r[3], ceilY, 0xf6f2e8, -1); surf(r[0], r[1], r[2], r[3], H); }
    room(0, ceilY, WALL, 0.9, WN, door); room(H, H - 0.1, WALL, 0.9, WN, null); shell(2 * H, door);
    bx('wood', 0.05, 0.16, sz - ez, sx, H - 0.15, (sz + ez) / 2, DARK); for (const z of [sz, ez]) bx('wood', hh - sx, 0.16, 0.05, (hh + sx) / 2, H - 0.15, z, DARK);
    const part = (x, z, w, d, y, h) => { bx('matte', w, h, d, x, y, z, WALL, { sg: 1 }); bx('wood', w + 0.02, 0.9, d + 0.04, x, y, z, WN, { sg: 1 }); bx('wood', w + 0.03, 0.05, d + 0.07, x, y + 0.9, z, DARK); coll(x, z, w, d, y, y + h, 'wall'); };
    const tube = (x, y, z, ry) => { at(x, y, z, ry, () => { bx('matte', 1.3, 0.05, 0.26, 0, 0, 0, 0xe9e9e6); bx('glow', 1.22, 0.03, 0.16, 0, -0.03, 0, 0xfff7e6, { k: 1.45 }); }); lamp(x, y - 0.1, z, 0.55, 0.16); };
    const seat = (x, y, z, ry) => at(x, y, z, ry, () => { // student faces local -Z
      bx('wood', 0.65, 0.035, 0.45, 0, 0.7, 0, PALE); bx('matte', 0.56, 0.11, 0.36, 0, 0.585, 0, 0x8d989c, { metal: 1 });
      for (let j = 0; j < 4; j++) { const a = j & 1 ? 1 : -1, b = j & 2 ? 1 : -1; bx('matte', 0.028, 0.7, 0.028, a * 0.28, 0, b * 0.18, 0x7d888d, { metal: 1 }); bx('matte', 0.024, b > 0 ? 0.82 : 0.42, 0.024, a * 0.17, 0, 0.57 + b * 0.16, 0x7d888d, { metal: 1 }); }
      bx('wood', 0.4, 0.03, 0.38, 0, 0.42, 0.57, PALE); bx('wood', 0.38, 0.19, 0.025, 0, 0.64, 0.72, PALE);
      if (R() < 0.45) { bx('matte', 0.2, 0.018, 0.27, -0.08, 0.735, 0, [0x7695ab, 0xc98291, 0xd6b46c][Math.floor(R() * 3)], { ry: R() * 0.5 - 0.25 }); cy('wood', 0.005, 0.005, 0.15, 0.14, 0.742, 0, 0xe0a33a, { rx: PI / 2, ry: 0.3, c: 1, n: 5 }); }
      coll(0, 0, 0.65, 0.45, y, y + 0.75); sit('school', 0, 0.46, 0.55, PI);
    });
    for (let f = 0; f < 2; f++) for (const s of [-1, 1]) {
      const y = f * H, h = f ? H - 0.1 : ceilY, zm = (zc - hd) / 2, dx = 5.45, dw = 1.5, th = -s * PI / 2;
      // partitions and sliding doors
      part(s * hh, (zc - hd) / 2, 0.12, zc + hd, y, h); part(s * (hh + dx - dw / 2) / 2, zc, dx - dw / 2 - hh, 0.12, y, h); part(s * (dx + dw / 2 + hw) / 2, zc, hw - dx - dw / 2, 0.12, y, h);
      bx('matte', dw, h - 2.1, 0.12, s * dx, y + 2.1, zc, WALL); bx('wood', dw + 0.1, 0.08, 0.18, s * dx, y + 2.06, zc, DARK);
      bx('wood', 1.3, 2.02, 0.04, s * (dx + 1.35), y, zc + 0.1, PALE); pl('glow', 0.8, 0.7, s * (dx + 1.35), y + 1.5, zc + 0.125, 0xfff0d2, { k: 0.95 });
      pl('art', 0.48, 0.66, s * (dx + 2.75), y + 1.6, zc + 0.068, 0xffffff, { cell: 'poster' + (f + (s > 0 ? 1 : 0)) }); pl('art', 0.48, 0.66, s * (dx + 3.5), y + 1.6, zc + 0.068, 0xffffff, { cell: 'poster2' });
      pl('art', 2.2, 1.1, s * (dx + 5.8), y + 1.65, zc + 0.068, 0xffffff, { cell: 'papers' });
      // blackboard wall: local +Z points into the class
      at(s * hw, y, zm, th, () => {
        bx('wood', 4.74, 1.5, 0.05, 0, 0.92, 0.03, MID); pl('art', 4.55, 1.32, 0, 1.67, 0.06, 0xffffff, { cell: 'chalk', sg: 1 }); bx('wood', 4.6, 0.035, 0.13, 0, 0.94, 0.1, PALE);
        for (let i = 0; i < 6; i++) cy('matte', 0.008, 0.008, 0.08, -1 + i * 0.16, 0.985, 0.11, [0xffffff, 0xf3c5cd, 0xf3e29a][i % 3], { rz: PI / 2, c: 1, n: 6 });
        bx('matte', 0.16, 0.05, 0.07, 1.2, 0.975, 0.11, 0x3e5f86); bx('wood', 4.4, 0.14, 1.1, 0, 0, 0.6, 0xbd8a59);
        bx('wood', 1.25, 0.04, 0.6, 0, 0.9, 1.55, MID); bx('wood', 1.15, 0.84, 0.03, 0, 0.06, 1.82, PALE); for (const t of [-1, 1]) bx('wood', 0.04, 0.9, 0.54, t * 0.58, 0, 1.55, PALE);
        books(0.34, -0.38, 0.94, 1.55, 0.2); cy('matte', 0.05, 0.035, 0.14, 0.42, 0.94, 1.55, 0x88a7a3); for (let i = 0; i < 3; i++) sp('matte', 0.04, 0.39 + i * 0.03, 1.13 + (i & 1) * 0.04, 1.55, 0xeaa6b5);
        coll(0, 1.55, 1.25, 0.6, y, y + 0.95); clock(0, 2.72, 0, 0, 0.2); bx('wood', 0.5, 0.26, 0.15, 1.1, 2.6, 0.08, PALE);
        pl('art', 0.5, 0.69, -3.05, 1.65, 0.012, 0xffffff, { cell: 'poster0' }); pl('art', 0.5, 0.69, 3.05, 1.65, 0.012, 0xffffff, { cell: 'poster1' });
        act('blackboard', 'Write on the blackboard', '黒板に書く', 0, 1.2, 0.9, 1.5);
      });
      const rows = Math.max(2, Math.min(4, Math.floor((hw - 9.3) / 1.4) + 1));
      for (let r = 0; r < rows; r++) for (let c = 0; c < 4; c++) seat(s * (hw - 3.4 - r * 1.4), y, zm + (c - 1.5) * 1.9, th);
      // rear cubbies
      at(s * (hh + 0.06), y, zm - 0.8, -th, () => {
        bx('wood', 4.4, 0.9, 0.02, 0, 0, 0.03, DARK);
        for (let i = 0; i <= 10; i++) bx('wood', 0.03, 0.9, 0.36, -2.2 + i * 0.44, 0, 0.2, PALE); for (let i = 0; i < 3; i++) bx('wood', 4.44, 0.03, 0.38, 0, 0.04 + i * 0.43, 0.2, PALE);
        for (let i = 0; i < 20; i++) if (R() < 0.7) bx('matte', 0.28, 0.24 + R() * 0.08, 0.22, -1.98 + (i % 10) * 0.44, i < 10 ? 0.07 : 0.5, 0.2, [0xa33f3e, 0x3c4c66, 0xc99b62, 0x6d8a6d][Math.floor(R() * 4)]);
        pl('art', 2.6, 1.15, 0, 1.75, 0.015, 0xffffff, { cell: 'papers' }); coll(0, 0.2, 4.4, 0.4, y, y + 0.95);
      });
      const span = hw - hh;
      for (let i = 0; i < 3; i++) win(s * (hh + span * (i + 0.5) / 3), y + 1.75, -hd, 0, span / 3 - 1, 1.5, 'view', 0xfff3df, 0xe8dcc6);
      for (let i = 0; i < 2; i++) { win(s * (hh + span * (i + 0.5) / 2), y + 1.75, hd, PI, 2.6, 1.3, 'view', 0, 0xe8dcc6); tube(s * (hh + span * (i + 0.5) / 2), y + h - 0.05, zc + 1.65, 0); }
      for (const a of [0.28, 0.74]) for (const b of [-2.2, 2.2]) tube(s * (hh + span * a), y + h - 0.05, zm + b, 0);
      dust(s * (hh + span / 2), y + 1.5, -hd + 1.7, span - 1, 2.2, 3, 2);
    }
    tube(-1.5, ceilY - 0.05, 0.5, 0); tube(0, ceilY - 0.05, zc + 1.65, 0); tube(-1.5, 2 * H - 0.15, 0, 0); tube(0, 2 * H - 0.15, zc + 1.65, 0);
    win(0, H + 1.75, hd, PI, 3, 1.3, 'view', 0, 0xe8dcc6); win(-1.4, H + 1.75, -hd, 0, 2.4, 1.4, 'view', 0xfff3df, 0xe8dcc6);
    // stairs rise towards -Z
    const rise = H / 16, mx = (sx + hh - 0.06) / 2, sw = hh - 0.06 - sx;
    for (let i = 0; i < 16; i++) { const z = sz - (i + 0.5) * run; bx('wood', sw, rise * (i + 1) - 0.003, run, mx, 0, z, 0xc08f5f); bx('matte', sw, 0.012, 0.045, mx, rise * (i + 1) - 0.006, z + run / 2 - 0.02, 0x5c4a3e); bx('matte', 0.022, 0.86, 0.022, sx + 0.06, rise * (i + 1), z, STEEL, { metal: 1 }); }
    const len = 16 * run, ang = Math.atan2(H, len); bx('wood', 0.07, 0.06, Math.hypot(H, len), sx + 0.06, H / 2 + 0.96, (sz + ez) / 2, DARK, { rx: ang, c: 1 });
    surf(sx, hh, ez, sz, H, 0); coll(sx, (sz + ez) / 2, 0.1, len, 0, H - 0.3, 'wall'); coll(mx, ez - 0.05, sw, 0.1, 0, H - 0.3, 'wall');
    const rail = (x0, z0, x1, z1) => { const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0), n = Math.ceil((w + d) / 0.3); for (let i = 0; i <= n; i++) bx('matte', 0.022, 0.95, 0.022, x0 + (x1 - x0) * i / n, H, z0 + (z1 - z0) * i / n, STEEL, { metal: 1 }); bx('wood', w + 0.07, 0.06, d + 0.07, (x0 + x1) / 2, H + 0.95, (z0 + z1) / 2, DARK); coll((x0 + x1) / 2, (z0 + z1) / 2, w + 0.08, d + 0.08, H, H + 1, 'rail'); };
    rail(sx, ez, sx, sz); rail(sx, sz, hh - 0.08, sz);
    act('stairs', 'Go upstairs', '二階へ', mx, 0, sz + 0.5, 1.3, { target: wp(mx, H, ez - 0.9) }); act('stairs', 'Go downstairs', '一階へ', mx, H, ez - 0.6, 1.3, { target: wp(mx, 0, sz + 0.9) });
    // genkan and shoe lockers
    const gx = door.x; floor('matte', gx - door.w / 2 - 0.3, gx + door.w / 2 + 0.3, hd - 1.3, hd, 0.012, 0x9a9790); bx('wood', door.w + 0.6, 0.04, 0.09, gx, 0, hd - 1.33, DARK);
    for (let i = 0; i < 5; i++) bx('wood', door.w, 0.03, 0.07, gx, 0.01, hd - 1.45 - i * 0.1, PALE);
    const lockers = (x, z, ry, n, rows) => at(x, 0, z, ry, () => {
      const w = n * 0.34, h = rows * 0.34; bx('wood', w + 0.06, h + 0.1, 0.34, 0, 0, 0.18, 0xa87850); bx('wood', w + 0.12, 0.04, 0.4, 0, h + 0.1, 0.19, MID);
      for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const a = -w / 2 + (i + 0.5) * 0.34, b = 0.07 + j * 0.34; bx('wood', 0.31, 0.3, 0.02, a, b, 0.36, j % 2 ? PALE : 0xd8ad7c); bx('matte', 0.07, 0.018, 0.02, a, b + 0.2, 0.375, 0x5a5552, { metal: 1 }); }
      for (let i = 0; i < 3; i++) for (const t of [-1, 1]) sp('matte', 0.06, -w / 3 + i * w / 3 + t * 0.06, h + 0.17, 0.2, [0xf3efe6, 0xb04a45, 0x4b658b][i], { s: [0.75, 0.6, 1.9] });
      coll(0, 0.19, w + 0.1, 0.4, 0, h + 0.15);
    });
    lockers(-hh + 0.07, zc - 2.4, PI / 2, 12, 4); lockers(-1.6, -hd, 0, 12, 4);
    for (const s of [-1, 1]) lockers(gx + s * (door.w / 2 + 1.35), hd, PI, 5, 3);
    act('shoes', 'Change shoes', '上履きにはきかえる', -hh + 0.9, 0.8, zc - 2.4, 1.5);
    finish();
  }

  // ---------- house ----------
  begin('house', opt.houseId || 'houseA');
  {
    const { hw, hd, H } = B, door = B.L.door, FL = 0.08, tx = 0.6, tz = hd - 2.15, PL = 0xe9dfc6;
    floor('matte', -hw, hw, -hd, hd, H, 0xe6d3b2, -1); room(0, H, PL, 0, 0, door); shell(H, door);
    for (let i = -3; i <= 3; i++) bx('wood', 0.07, 0.07, 2 * hd, i * hw / 3.5, H - 0.07, 0, MID);
    // genkan, raised hall and kitchen floor
    const ga = door.x - 1.1, gb = door.x + 1.1, gz = hd - 1.15;
    floor('matte', ga, gb, gz, hd, 0.01, 0x8d8a84); surf(ga, gb, gz, hd, 0.01);
    for (const r of [[tx, hw, -hd, gz], [-hw, tx, tz, gz], [-hw, ga, gz, hd], [gb, hw, gz, hd]]) { floor('wood', r[0], r[1], r[2], r[3], FL, 0xb98654); surf(r[0], r[1], r[2], r[3], FL); }
    bx('wood', gb - ga, FL + 0.01, 0.1, (ga + gb) / 2, 0, gz, DARK); for (const x of [ga, gb]) bx('wood', 0.06, FL + 0.01, hd - gz, x, 0, (hd + gz) / 2, DARK);
    for (let i = 0; i < 4; i++) sp('matte', 0.06, door.x - 0.35 + (i >> 1) * 0.55 + (i & 1) * 0.14, 0.045, gz + 0.35, i < 2 ? 0x3d4a5e : 0xb9737c, { s: [0.75, 0.55, 2] });
    bx('wood', 0.95, 0.8, 0.36, gb + 0.65, FL, hd - 0.25, MID); for (const s of [-1, 1]) bx('wood', 0.43, 0.68, 0.02, gb + 0.65 + s * 0.225, FL + 0.06, hd - 0.44, PALE); coll(gb + 0.65, hd - 0.25, 0.95, 0.4, 0, 0.9);
    lathe('matte', [[0, 0], [0.05, 0], [0.09, 0.09], [0.03, 0.2], [0.045, 0.24], [0, 0.22]], gb + 0.4, FL + 0.8, hd - 0.25, 0x5f7f88);
    // tatami in a staggered lay
    const rows = Math.max(4, Math.round((tz + hd) / 0.95)), mw = (tx + hw) / 2, md = (tz + hd) / rows;
    for (let r = 0; r < rows; r++) for (const q of r % 2 ? [[0, 0.5], [0.5, 1], [1.5, 0.5]] : [[0, 1], [1, 1]]) pl('art', q[1] * mw - 0.008, md - 0.008, -hw + (q[0] + q[1] / 2) * mw, FL + 0.005, -hd + (r + 0.5) * md, r % 2 ? 0xffffff : 0xf3f0df, { cell: 'tatami', rx: -PI / 2, sg: 1, u1: q[1] });
    floor('matte', -hw, tx, -hd, tz, FL, 0x4a4a38); surf(-hw, tx, -hd, tz, FL);
    // shoji: glowing paper with lattice
    const shoji = (x, z, ry, w) => at(x, FL, z, ry, () => {
      bx('glow', w - 0.06, 1.55, 0.014, 0, 0.42, 0, 0xfff1d6, { k: 1.1 }); bx('wood', w - 0.04, 0.38, 0.03, 0, 0.03, 0, MID);
      for (const s of [-1, 1]) bx('wood', 0.045, 2, 0.045, s * (w / 2 - 0.024), 0, 0, DARK); for (const y of [0, 0.4, 1.96]) bx('wood', w, 0.045, 0.045, 0, y, 0, DARK);
      for (let i = 1; i < 4; i++) bx('wood', 0.014, 1.54, 0.03, -w / 2 + i * w / 4, 0.43, 0, MID); for (let i = 1; i < 5; i++) bx('wood', w - 0.06, 0.014, 0.03, 0, 0.42 + i * 0.31, 0, MID);
    });
    const s1 = tz - 1.5 + hd, n1 = Math.max(2, Math.round(s1 / 0.9)), n2 = Math.max(3, Math.round((tx + hw) / 0.9));
    for (let i = 0; i < n1; i++) shoji(tx, -hd + (i + 0.5) * s1 / n1, PI / 2, s1 / n1); for (let i = 0; i < n2; i++) shoji(-hw + (i + 0.5) * (tx + hw) / n2, tz, 0, (tx + hw) / n2);
    coll(tx, -hd + s1 / 2, 0.08, s1, 0, 2.1, 'wall'); coll((tx - hw) / 2, tz, tx + hw, 0.08, 0, 2.1, 'wall');
    const top = FL + 2; bx('matte', 0.06, H - top, tz + hd, tx, top, (tz - hd) / 2, PL); bx('matte', tx + hw, H - top, 0.06, (tx - hw) / 2, top, tz, PL); bx('wood', 0.1, 0.08, tz + hd, tx, top, (tz - hd) / 2, DARK); bx('wood', tx + hw, 0.08, 0.1, (tx - hw) / 2, top, tz, DARK); bx('wood', 0.11, H, 0.11, tx, 0, tz, DARK);
    win(-hw, 1.45, -0.6, PI / 2, 1.9, 1.15, 'paper', 0, DARK); win((tx - hw) / 2, 1.55, -hd, 0, 2, 1, 'paper', 0, DARK);
    framed('art1', 0.66, 0.5, -hw, 1.55, tz - 0.75, PI / 2);
    // low table, cushions, tea
    const ax = (tx - hw) / 2 + 0.2, az = tz - 1.55;
    bx('wood', 1.2, 0.05, 0.8, ax, FL + 0.32, az, 0x8a5636); bx('wood', 1.08, 0.06, 0.68, ax, FL + 0.26, az, DARK); for (let j = 0; j < 4; j++) bx('wood', 0.07, 0.27, 0.07, ax + (j & 1 ? 0.5 : -0.5), FL, az + (j & 2 ? 0.3 : -0.3), DARK); coll(ax, az, 1.2, 0.8, 0, 0.5);
    for (const q of [[0, 0.76, PI], [0, -0.76, 0], [0.98, 0, -PI / 2], [-0.98, 0, PI / 2]]) { sp('matte', 0.3, ax + q[0], FL + 0.045, az + q[1], q[0] ? 0x506684 : 0xa95550, { s: [0.95, 0.16, 0.95] }); sit('tatami', ax + q[0], FL + 0.09, az + q[1], q[2]); cup(ax + q[0] * 0.42, FL + 0.37, az + q[1] * 0.36, 0x8ba394); }
    lathe('matte', [[0, 0], [0.06, 0], [0.095, 0.05], [0.07, 0.11], [0.02, 0.125], [0.02, 0.15], [0, 0.15]], ax, FL + 0.37, az, 0x40504d); cy('matte', 0.012, 0.02, 0.1, ax + 0.12, FL + 0.44, az, 0x40504d, { rz: -0.9, c: 1, n: 7 });
    lathe('glow', [[0.09, 0], [0.2, 0.07], [0.25, 0.18], [0.2, 0.29], [0.09, 0.36]], ax, 1.95, az, 0xffe8c2, 1, { k: 1.35, n: 16 }); cy('matte', 0.008, 0.008, H - 2.3, ax, 2.3, az, 0x2c2723, { n: 5 }); lamp(ax, 1.85, az, 1.15, 0.3);
    // futon
    const fx = -hw + 1.3, fz = -hd + 0.72;
    bx('matte', 2, 0.1, 1, fx, FL + 0.005, fz, 0xf5f0e5); sp('matte', 1, fx + 0.28, FL + 0.13, fz, 0x8fa6b4, { s: [0.76, 0.1, 0.56] }); bx('matte', 0.24, 0.05, 1.03, fx - 0.34, FL + 0.16, fz, 0xf7f2e8); sp('matte', 0.25, fx - 0.75, FL + 0.15, fz, 0xfdf9ef, { s: [0.7, 0.3, 1.2] });
    act('sleep', 'Rest on the futon', '布団で休む', fx, FL, fz + 0.5, 1.2); act('tea', 'Drink tea', 'お茶を飲む', ax, FL + 0.4, az, 1.4);
    // kitchen
    const ka = tx + 0.12, kw = hw - ka, kx = (ka + hw) / 2, kz = -hd + 0.33;
    bx('wood', kw - 0.72, 0.82, 0.58, kx - 0.36, FL, kz, 0xc89562); bx('matte', kw - 0.7, 0.05, 0.64, kx - 0.36, FL + 0.82, kz, 0xc9cccb, { metal: 1 }); const kn = Math.round((kw - 0.72) / 0.5), pw = (kw - 0.72) / kn;
    for (let i = 0; i < kn; i++) { bx('wood', pw - 0.03, 0.7, 0.02, ka + (i + 0.5) * pw, FL + 0.08, kz + 0.3, PALE); bx('matte', 0.16, 0.018, 0.025, ka + (i + 0.5) * pw, FL + 0.68, kz + 0.32, 0x55504c, { metal: 1 }); }
    bx('matte', 0.64, 1.72, 0.62, hw - 0.36, FL, kz, 0xe7e5dc); bx('matte', 0.6, 0.02, 0.01, hw - 0.36, FL + 1.1, kz + 0.313, 0x77777a); for (const y of [0.75, 1.2]) bx('matte', 0.025, 0.28, 0.03, hw - 0.62, FL + y, kz + 0.33, STEEL, { metal: 1 }); coll(kx, kz, kw, 0.66, 0, 1.8);
    bx('wood', kw - 0.9, 0.04, 0.3, kx - 0.36, FL + 1.72, kz - 0.1, MID);
    for (let i = 0; i < 5; i++) cy('matte', 0.045, 0.045, 0.11, ka + 0.35 + i * 0.24, FL + 1.76, kz - 0.1, [0xb95550, 0x506684, 0x8ba394, 0xe0cfa8, 0x7d6a8a][i], { n: 9 });
    lathe('glow', [[0.07, 0], [0.17, 0.06], [0.21, 0.15], [0.17, 0.24], [0.07, 0.3]], kx - 0.3, 2.0, kz + 1.15, 0xffe8c2, 1, { k: 1.2, n: 14 });
    cy('matte', 0.008, 0.008, H - 2.3, kx - 0.3, 2.3, kz + 1.15, 0x2c2723, { n: 5 }); lamp(kx - 0.3, 1.92, kz + 1.15, 0.9, 0.32);
    act('cook', 'Cook something', '料理する', kx - 0.36, FL + 0.9, kz + 0.55, 1.3);
    finish();
  }
  // ---------- lights, clock hands, dust ----------
  const lightSpots = pretty
    ? [[cafe, 0, 2.4, 0], [school, -6, 2.8, 0], [school, 6, 2.8, 0], [cafe, 0, 2.4, 2.5]]
    : [[cafe, 0, 2.4, 0], [school, 0, 2.8, 0]];
  for (const [b, x, y, z] of lightSpots) {
    const pl = new THREE.PointLight(0xffdfae, pretty ? 14 : 10, 13, 1.8);
    pl.position.set(x, y, z); b.g.add(pl); lights.push(pl);
  }
  let handMesh = null;
  if (clocks.length) {
    const hg = new THREE.BufferGeometry();
    const hp = [];
    for (const m of clocks) {
      const a = new THREE.Vector3(0, 0, 0).applyMatrix4(m);
      const b2 = new THREE.Vector3(0, 0.62, 0).applyMatrix4(m);
      hp.push(a.x, a.y, a.z, b2.x, b2.y, b2.z);
    }
    hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hp), 3));
    handMesh = new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0x2c2723 }));
    handMesh.name = 'interior-clock-hands'; root.add(handMesh);
  }
  let dustMesh = null, dustBase = null;
  if (dustVols.length) {
    const pts = [];
    for (const [m, x, y, z, w, h, d, n] of dustVols) {
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(x + (R() - 0.5) * w, y + (R() - 0.5) * h, z + (R() - 0.5) * d).applyMatrix4(m);
        pts.push(v.x, v.y, v.z);
      }
    }
    dustBase = new Float32Array(pts);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    dustMesh = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffe9c4, size: 0.02, transparent: true, opacity: 0.55, depthWrite: false }));
    dustMesh.name = 'interior-dust'; root.add(dustMesh);
  }
  const update = (time, delta) => {
    U.time.value = time;
    if (fan) fan.rotation.y = time * 2.4;
    if (dustMesh) {
      const a = dustMesh.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        a.array[i * 3] = dustBase[i * 3] + Math.sin(time * 0.35 + i) * 0.05;
        a.array[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(time * 0.22 + i * 1.7) * 0.04;
      }
      a.needsUpdate = true;
    }
  };
  const dispose = () => {
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    if (handMesh) handMesh.material.dispose();
    if (dustMesh) dustMesh.material.dispose();
  };
  return { group: root, colliders, sitPoints, interactables, drawCalls: meshes.length + (handMesh ? 1 : 0) + (dustMesh ? 1 : 0), update, dispose };
}
