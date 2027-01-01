// Partner Japanese town - buildings module.
// Every building is written into a few shared per-material buffers, so a whole zone
// of the town costs one draw call per material.
//
// Local building space: front faces +z, width runs along x, depth along z, ground y = 0.
// Box, panel and cylinder positions use the centre for x/z and the BOTTOM for y.

const MATERIAL_KEYS = ['plaster', 'wood', 'roof', 'paint', 'sign', 'glow'];
const SHADOW_CASTERS = { plaster: true, roof: true };
const METRES_PER_TILE = { plaster: 3, wood: 1.2, roof: 1.6, paint: 1, sign: 1, glow: 1 };
const PI = Math.PI;

const COLORS = {
  white: 0xffffff,
  plaster: 0xfbf6ea,
  cream: 0xf3e6cd,
  beam: 0x4f3828,
  lattice: 0x5d412d,
  floor: 0xb88a5c,
  furniture: 0x94643d,
  pale: 0xd7b184,
  slate: 0x77818e,
  indigo: 0x5b6c94,
  terracotta: 0xbd7355,
  moss: 0x788b66,
  stone: 0xa9a59b,
  paving: 0xc4beb0,
  concrete: 0xcbc8c0,
  gravel: 0x8f8a82,
  steel: 0x8d979d,
  dark: 0x33302e,
  red: 0xc8483b,
  brick: 0xad6248,
  pot: 0xa8694c,
  potBlue: 0x577e92,
  leaf: 0x6f9a55,
  leafDark: 0x4f7d4c,
  sakura: 0xf2afc3,
  ceramic: 0xfaf5ec,
  coffee: 0x4a2b1a,
  teal: 0x56a3a0,
  railGreen: 0x5f8273,
  yellow: 0xe8c04c,
  crust: 0xd59a50,
  tomato: 0xcf5234,
  cheese: 0xf6d77c
};

// Atlas cells in pixels: [x, y, width, height] on 512 x 512 canvases.
const SIGN = {
  cafe: [0, 0, 256, 64],
  pizza: [256, 0, 256, 64],
  restaurant: [0, 64, 256, 64],
  hotel: [256, 64, 256, 64],
  school: [0, 128, 256, 64],
  station: [256, 128, 256, 64],
  bus: [0, 192, 256, 64],
  nameA: [256, 192, 128, 64],
  nameB: [384, 192, 128, 64],
  norenCafe: [0, 256, 128, 128],
  norenPizza: [128, 256, 128, 128],
  norenRestaurant: [256, 256, 128, 128],
  norenHotel: [384, 256, 128, 128],
  chalk: [0, 384, 128, 128],
  vending: [128, 384, 128, 128],
  timetable: [256, 384, 128, 128],
  clock: [384, 384, 128, 128]
};

const GLOW = {
  shoji: [0, 0, 256, 256],
  warm: [256, 0, 256, 256],
  koshi: [0, 256, 256, 256],
  cool: [256, 256, 256, 128],
  lanternRed: [256, 384, 128, 128],
  lanternWhite: [384, 384, 128, 128]
};

const SERIF = 'Hiragino Mincho ProN, Yu Mincho, Noto Serif CJK JP, Noto Serif JP, serif';
const SANS = 'Hiragino Sans, Yu Gothic, Noto Sans CJK JP, Noto Sans JP, sans-serif';

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------

function seededRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTexture(THREE, size, repeat, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  return texture;
}

function drawWood(ctx, size) {
  const rnd = seededRandom(11);
  const plank = size / 4;
  const tones = ['#e6d6bd', '#dccaae', '#eadbc4', '#d8c5a8'];
  for (let i = 0; i < 4; i++) {
    const y = i * plank;
    ctx.fillStyle = tones[i];
    ctx.fillRect(0, y, size, plank);
    for (let g = 0; g < 13; g++) {
      const gy = y + 3 + rnd() * (plank - 6);
      const amp = rnd() * 2.2;
      const waves = 1 + Math.floor(rnd() * 2);
      const phase = rnd() * PI * 2;
      ctx.strokeStyle = 'rgba(96,66,38,' + (0.1 + rnd() * 0.2).toFixed(3) + ')';
      ctx.lineWidth = 0.6 + rnd() * 1.3;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const yy = gy + Math.sin((x / size) * PI * 2 * waves + phase) * amp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(50,32,18,0.55)';
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, y + 2, size, 1);
  }
}

function drawPlaster(ctx, size) {
  const rnd = seededRandom(23);
  ctx.fillStyle = '#f8f5ee';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(150,135,112,0.1)';
    const s = 1 + rnd() * 3;
    ctx.fillRect(rnd() * size, rnd() * size, s, s * 0.7);
  }
}

function drawRoof(ctx, size) {
  const cell = size / 4;
  for (let c = 0; c < 4; c++) {
    const x = c * cell;
    const g = ctx.createLinearGradient(x, 0, x + cell, 0);
    g.addColorStop(0, '#8b8b8b');
    g.addColorStop(0.12, '#b4b4b4');
    g.addColorStop(0.5, '#cfcfcf');
    g.addColorStop(0.68, '#f4f4f4');
    g.addColorStop(0.86, '#d2d2d2');
    g.addColorStop(1, '#7c7c7c');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, cell, size);
  }
  for (let r = 0; r < 4; r++) {
    const y = r * cell;
    const g = ctx.createLinearGradient(0, y, 0, y + cell);
    g.addColorStop(0, 'rgba(0,0,0,0.5)');
    g.addColorStop(0.16, 'rgba(0,0,0,0.12)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(0.93, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, cell);
  }
}

function drawLantern(ctx, x, y, base, edge, ink, char) {
  const g = ctx.createLinearGradient(0, y, 0, y + 128);
  g.addColorStop(0, edge);
  g.addColorStop(0.5, base);
  g.addColorStop(1, edge);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, 128, 128);
  ctx.fillStyle = 'rgba(70,25,10,0.22)';
  for (let i = 0; i < 9; i++) ctx.fillRect(x, y + 6 + i * 14, 128, 2);
  ctx.save();
  ctx.translate(x + 64, y + 66);
  ctx.scale(0.42, 1);
  ctx.fillStyle = ink;
  ctx.font = 'bold 74px ' + SERIF;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 0, 0);
  ctx.restore();
}

function drawGlow(ctx) {
  const frame = '#4a3324';
  // Paper shoji window.
  let g = ctx.createRadialGradient(128, 128, 20, 128, 128, 180);
  g.addColorStop(0, '#fff3d2');
  g.addColorStop(1, '#f6d79c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = frame;
  for (let i = 1; i < 6; i++) ctx.fillRect(Math.round((i * 256) / 6) - 2, 0, i === 3 ? 9 : 4, 256);
  for (let i = 1; i < 5; i++) ctx.fillRect(0, Math.round((i * 256) / 5) - 2, 256, 4);
  ctx.lineWidth = 16;
  ctx.strokeStyle = frame;
  ctx.strokeRect(0, 0, 256, 256);

  // Warm glass window with curtains.
  g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#ffe3a0');
  g.addColorStop(1, '#f4b468');
  ctx.fillStyle = g;
  ctx.fillRect(256, 0, 256, 256);
  ctx.fillStyle = 'rgba(255,246,224,0.8)';
  ctx.fillRect(266, 0, 46, 256);
  ctx.fillRect(456, 0, 46, 256);
  ctx.fillStyle = 'rgba(176,122,70,0.35)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(274 + i * 10, 0, 3, 256);
    ctx.fillRect(464 + i * 10, 0, 3, 256);
  }
  ctx.fillStyle = 'rgba(112,74,44,0.5)';
  ctx.fillRect(338, 190, 30, 58);
  ctx.fillStyle = 'rgba(96,128,70,0.75)';
  ctx.beginPath();
  ctx.arc(353, 176, 25, 0, PI * 2);
  ctx.fill();
  ctx.fillStyle = frame;
  ctx.fillRect(379, 0, 10, 256);
  ctx.fillRect(256, 78, 256, 6);
  ctx.strokeRect(256, 0, 256, 256);

  // Koshi lattice, lit from behind.
  g = ctx.createLinearGradient(0, 256, 0, 512);
  g.addColorStop(0, '#ffdf9e');
  g.addColorStop(1, '#eeb365');
  ctx.fillStyle = g;
  ctx.fillRect(0, 256, 256, 256);
  ctx.fillStyle = '#50382a';
  for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 256, 8, 256);
  for (let i = 0; i < 4; i++) ctx.fillRect(0, 256 + i * 82, 256, 10);
  ctx.fillRect(122, 256, 14, 256);

  // Daylight glass for school windows.
  g = ctx.createLinearGradient(256, 256, 400, 384);
  g.addColorStop(0, '#6f9cb2');
  g.addColorStop(0.5, '#b7d6de');
  g.addColorStop(1, '#7eaabd');
  ctx.fillStyle = g;
  ctx.fillRect(256, 256, 256, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 2; i++) {
    const x = 282 + i * 128;
    ctx.beginPath();
    ctx.moveTo(x, 384);
    ctx.lineTo(x + 48, 256);
    ctx.lineTo(x + 70, 256);
    ctx.lineTo(x + 22, 384);
    ctx.fill();
  }
  ctx.fillStyle = '#eef0ec';
  for (let i = 0; i <= 4; i++) ctx.fillRect(Math.min(506, 253 + i * 64), 256, 6, 128);
  ctx.fillRect(256, 256, 256, 5);
  ctx.fillRect(256, 292, 256, 4);
  ctx.fillRect(256, 379, 256, 5);

  drawLantern(ctx, 256, 384, '#f0664b', '#bb3527', '#fff1d8', '灯');
  drawLantern(ctx, 384, 384, '#fff2d0', '#efc888', '#4c2c1c', '桜');
}

function drawSignBoard(ctx, cell, bg, ink, title, sub) {
  const x = cell[0];
  const y = cell[1];
  const w = cell[2];
  const h = cell[3];
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(40,20,8,0.1)';
  for (let i = 0; i < 7; i++) ctx.fillRect(x, y + 5 + i * 9, w, 1);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px ' + SERIF;
  ctx.fillText(title, x + w / 2, y + (sub ? 26 : 33), w - 20);
  if (sub) {
    ctx.font = 'bold 11px ' + SANS;
    ctx.fillText(sub, x + w / 2, y + 51, w - 24);
  }
}

function drawNoren(ctx, cell, bg, chars) {
  const x = cell[0];
  const y = cell[1];
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 32; i++) ctx.fillRect(x + i * 4, y, 1, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(x, y + 110, 128, 3);
  ctx.fillStyle = '#fff8ea';
  ctx.font = 'bold 29px ' + SERIF;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) ctx.fillText(chars[i], x + 16 + i * 32, y + 62, 29);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x, y, 128, 10);
}

function drawSigns(ctx) {
  ctx.fillStyle = '#6b4a30';
  ctx.fillRect(0, 0, 512, 512);
  drawSignBoard(ctx, SIGN.cafe, '#f2dfbd', '#4a2c1b', '喫茶 さくら', 'CAFE SAKURA');
  drawSignBoard(ctx, SIGN.pizza, '#a63f2f', '#fff0d2', '石窯ピザ', 'PIZZA');
  drawSignBoard(ctx, SIGN.restaurant, '#3f5542', '#fbeecb', 'お食事処', 'RESTAURANT');
  drawSignBoard(ctx, SIGN.hotel, '#37435f', '#f8e4b4', 'ホテル花川', 'HOTEL HANAKAWA');
  drawSignBoard(ctx, SIGN.school, '#f4eee0', '#2f4a42', '桜川学校', 'SAKURAGAWA SCHOOL');
  drawSignBoard(ctx, SIGN.station, '#fafaf4', '#24514f', '桜川駅', 'SAKURAGAWA STATION');
  drawSignBoard(ctx, SIGN.bus, '#3f8f8c', '#ffffff', 'バスのりば', 'BUS STOP');
  drawSignBoard(ctx, SIGN.nameA, '#e9d3a9', '#3c2517', '山田', '');
  drawSignBoard(ctx, SIGN.nameB, '#e9d3a9', '#3c2517', '田中', '');
  drawNoren(ctx, SIGN.norenCafe, '#39507c', 'さくら茶');
  drawNoren(ctx, SIGN.norenPizza, '#b54a38', '石窯ピザ');
  drawNoren(ctx, SIGN.norenRestaurant, '#4f6a4b', 'お食事処');
  drawNoren(ctx, SIGN.norenHotel, '#6c4568', '花川の宿');

  // Chalkboard menu.
  ctx.fillStyle = '#2f4239';
  ctx.fillRect(0, 384, 128, 128);
  ctx.strokeStyle = '#a77b4e';
  ctx.lineWidth = 8;
  ctx.strokeRect(2, 386, 124, 124);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd6df';
  ctx.font = 'bold 15px ' + SANS;
  ctx.fillText('本日のメニュー', 64, 404, 106);
  ctx.font = 'bold 13px ' + SANS;
  ctx.fillStyle = '#f6f4e8';
  const menu = [['コーヒー', '¥400'], ['抹茶ラテ', '¥480'], ['桜ケーキ', '¥520'], ['プリン', '¥380']];
  menu.forEach((row, i) => {
    ctx.textAlign = 'left';
    ctx.fillText(row[0], 12, 428 + i * 20, 60);
    ctx.textAlign = 'right';
    ctx.fillText(row[1], 117, 428 + i * 20, 42);
  });

  // Vending machine front.
  ctx.fillStyle = '#f1f1ec';
  ctx.fillRect(128, 384, 128, 128);
  ctx.fillStyle = '#cf4a42';
  ctx.fillRect(128, 384, 128, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px ' + SANS;
  ctx.textAlign = 'center';
  ctx.fillText('つめた〜い', 192, 391, 100);
  ctx.fillStyle = '#cfe5ea';
  ctx.fillRect(136, 402, 112, 62);
  const drinks = ['#4f8fc4', '#d9534a', '#69a86a', '#e7b547', '#8a5a3c', '#f09bb4'];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 6; c++) {
      const x = 141 + c * 18;
      const y = 406 + r * 30;
      ctx.fillStyle = drinks[(c + r * 2) % 6];
      ctx.fillRect(x, y + 3, 11, 17);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 2, y, 7, 3);
      ctx.fillRect(x, y + 9, 11, 3);
      ctx.fillStyle = '#3a6ea0';
      ctx.fillRect(x + 1, y + 23, 9, 3);
    }
  }
  ctx.fillStyle = '#3c3f42';
  ctx.fillRect(144, 484, 70, 18);
  ctx.fillStyle = '#777d80';
  ctx.fillRect(224, 472, 18, 26);

  // Timetable poster.
  ctx.fillStyle = '#fbf9f0';
  ctx.fillRect(256, 384, 128, 128);
  ctx.fillStyle = '#2f7f7c';
  ctx.fillRect(256, 384, 128, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px ' + SANS;
  ctx.fillText('時刻表', 320, 397);
  ctx.font = '11px ' + SANS;
  for (let r = 0; r < 6; r++) {
    ctx.fillStyle = r % 2 ? '#ffffff' : '#e7f0ec';
    ctx.fillRect(260, 412 + r * 16, 120, 16);
    ctx.fillStyle = '#26403f';
    ctx.fillText(7 + r * 2 + '時   05   25   45', 320, 420 + r * 16, 112);
  }

  // Clock.
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(384, 384, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#3c3530';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(448, 448, 54, 0, PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    ctx.beginPath();
    ctx.moveTo(448 + Math.sin(a) * 41, 448 - Math.cos(a) * 41);
    ctx.lineTo(448 + Math.sin(a) * 47, 448 - Math.cos(a) * 47);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(424, 434);
  ctx.lineTo(448, 448);
  ctx.lineTo(480, 428);
  ctx.stroke();
}

function createMaterials(THREE) {
  const plasterMap = makeTexture(THREE, 256, true, drawPlaster);
  const woodMap = makeTexture(THREE, 256, true, drawWood);
  const roofMap = makeTexture(THREE, 256, true, drawRoof);
  const signMap = makeTexture(THREE, 512, false, drawSigns);
  const glowMap = makeTexture(THREE, 512, false, drawGlow);
  const standard = (options) => new THREE.MeshStandardMaterial(
    Object.assign({ vertexColors: true, metalness: 0 }, options)
  );
  const materials = {
    plaster: standard({ map: plasterMap, roughness: 0.95 }),
    wood: standard({ map: woodMap, roughness: 0.8 }),
    roof: standard({ map: roofMap, roughness: 0.62 }),
    paint: standard({ roughness: 0.75 }),
    sign: standard({ map: signMap, roughness: 0.85, side: THREE.DoubleSide }),
    glow: standard({
      map: glowMap,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: glowMap,
      emissiveIntensity: 0.5,
      roughness: 0.45
    })
  };
  for (const key of MATERIAL_KEYS) materials[key].name = 'buildings-' + key;
  return { materials, textures: [plasterMap, woodMap, roofMap, signMap, glowMap] };
}

// ---------------------------------------------------------------------------
// Geometry pen: writes primitives straight into shared batches
// ---------------------------------------------------------------------------

function createZone() {
  const zone = {};
  for (const key of MATERIAL_KEYS) zone[key] = { pos: [], nor: [], uv: [], col: [], idx: [] };
  return zone;
}

function createPen(THREE, zone, placeId, place, palette, out) {
  const origin = place.position;
  const baseY = origin.y || 0;
  let m = new THREE.Matrix4().makeRotationY(place.rotationY || 0).setPosition(origin.x, baseY, origin.z);
  let counter = 0;
  const tmp = new THREE.Vector3();
  const pen = {};

  function put(batch, x, y, z, nx, ny, nz, u, v, c) {
    const e = m.elements;
    const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
    const wny = e[1] * nx + e[5] * ny + e[9] * nz;
    batch.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], wy, e[2] * x + e[6] * y + e[10] * z + e[14]);
    batch.nor.push(e[0] * nx + e[4] * ny + e[8] * nz, wny, e[2] * nx + e[6] * ny + e[10] * nz);
    batch.uv.push(u, v);
    // Cheap baked occlusion: darker undersides and wall feet.
    let shade = wny < -0.5 ? 0.66 : 1;
    if (wy - baseY < 0.12 && Math.abs(wny) < 0.5) shade *= 0.8;
    batch.col.push(c[0] * shade, c[1] * shade, c[2] * shade);
    return batch.pos.length / 3 - 1;
  }

  function cellRect(cell) {
    return [
      (cell[0] + 1) / 512,
      1 - (cell[1] + cell[3] - 1) / 512,
      (cell[0] + cell[2] - 1) / 512,
      1 - (cell[1] + 1) / 512
    ];
  }

  // Counter-clockwise quad seen from its visible side: a-b is the lower edge.
  pen.quad = function quad(mat, a, b, c, d, lu, lv, color, cell) {
    const batch = zone[mat];
    const col = color || palette.white;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    let uv;
    if (cell) {
      const r = cellRect(cell);
      uv = [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]];
    } else {
      const s = 1 / METRES_PER_TILE[mat];
      const off = mat === 'wood' || mat === 'plaster' ? (counter++ * 0.37) % 1 : 0;
      const p = lu * s, q = lv * s;
      if (mat === 'wood' && lv > lu) uv = [off, off, off, off + p, off + q, off + p, off + q, off];
      else uv = [off, off, off + p, off, off + p, off + q, off, off + q];
    }
    const i = put(batch, a[0], a[1], a[2], nx, ny, nz, uv[0], uv[1], col);
    put(batch, b[0], b[1], b[2], nx, ny, nz, uv[2], uv[3], col);
    put(batch, c[0], c[1], c[2], nx, ny, nz, uv[4], uv[5], col);
    put(batch, d[0], d[1], d[2], nx, ny, nz, uv[6], uv[7], col);
    batch.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };

  pen.box = function box(mat, x, y, z, w, h, d, color) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    pen.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], w, h, color);
    pen.quad(mat, [x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], w, h, color);
    pen.quad(mat, [x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], d, h, color);
    pen.quad(mat, [x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], d, h, color);
    pen.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], w, d, color);
    pen.quad(mat, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], w, d, color);
  };

  // Flat picture facing +z.
  pen.panel = function panel(mat, x, y, z, w, h, cell, color) {
    const x0 = x - w / 2, x1 = x + w / 2;
    pen.quad(mat, [x0, y, z], [x1, y, z], [x1, y + h, z], [x0, y + h, z], w, h, color, cell);
  };

  pen.cyl = function cyl(mat, x, y, z, rBottom, rTop, h, seg, color, cell) {
    const batch = zone[mat];
    const col = color || palette.white;
    const r = cell ? cellRect(cell) : [0, 0, 1, 1];
    const slope = (rBottom - rTop) / h;
    const inv = 1 / Math.hypot(1, slope);
    let first = -1;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * PI * 2 - PI;
      const s = Math.sin(t), c = Math.cos(t);
      const u = r[0] + (r[2] - r[0]) * (i / seg);
      const k = put(batch, x + s * rBottom, y, z + c * rBottom, s * inv, slope * inv, c * inv, u, r[1], col);
      put(batch, x + s * rTop, y + h, z + c * rTop, s * inv, slope * inv, c * inv, u, r[3], col);
      if (first < 0) first = k;
    }
    for (let i = 0; i < seg; i++) {
      const k = first + i * 2;
      batch.idx.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
    if (cell) return;
    for (let side = 0; side < 2; side++) {
      const ny = side ? 1 : -1;
      const rad = side ? rTop : rBottom;
      const yy = side ? y + h : y;
      const centre = put(batch, x, yy, z, 0, ny, 0, 0.5, 0.5, col);
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * PI * 2;
        put(batch, x + Math.sin(t) * rad, yy, z + Math.cos(t) * rad, 0, ny, 0,
          0.5 + Math.sin(t) * 0.2, 0.5 + Math.cos(t) * 0.2, col);
      }
      for (let i = 1; i <= seg; i++) {
        if (side) batch.idx.push(centre, centre + i, centre + i + 1);
        else batch.idx.push(centre, centre + i + 1, centre + i);
      }
    }
  };

  // Runs fn inside a moved / rotated child frame.
  pen.at = function at(x, y, z, ry, fn, rx, rz) {
    const previous = m;
    const child = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0))
      .setPosition(x, y, z);
    m = previous.clone().multiply(child);
    fn();
    m = previous;
  };

  function worldPoint(x, y, z) {
    tmp.set(x, y, z).applyMatrix4(m);
    return { x: tmp.x, y: tmp.y, z: tmp.z };
  }

  function worldBounds(x, z, w, d) {
    const min = { x: Infinity, z: Infinity };
    const max = { x: -Infinity, z: -Infinity };
    for (let i = 0; i < 4; i++) {
      const q = worldPoint(x + (i & 1 ? w : -w) / 2, 0, z + (i & 2 ? d : -d) / 2);
      min.x = Math.min(min.x, q.x);
      min.z = Math.min(min.z, q.z);
      max.x = Math.max(max.x, q.x);
      max.z = Math.max(max.z, q.z);
    }
    return { min, max };
  }

  pen.collider = function collider(x, z, w, d) {
    out.colliders.push(Object.assign({ place: placeId }, worldBounds(x, z, w, d)));
  };

  pen.surface = function surface(x, z, w, d, height) {
    out.surfaces.push(Object.assign({ place: placeId, y: baseY + height }, worldBounds(x, z, w, d)));
  };

  // Seat in the current frame; the sitter looks along local +z.
  pen.sit = function sit(id, x, y, z) {
    const e = m.elements;
    const fx = e[8], fz = e[10];
    const fullId = placeId + '-' + id;
    out.sitPoints.push({
      id: fullId,
      place: placeId,
      position: worldPoint(x, y, z),
      facing: { x: fx, z: fz },
      rotationY: Math.atan2(fx, fz)
    });
    return fullId;
  };

  pen.interact = function interact(id, type, label, x, y, z, radius, sitIds) {
    const item = { id: placeId + '-' + id, place: placeId, type, label, position: worldPoint(x, y, z), radius };
    if (sitIds) item.sitPointIds = sitIds;
    out.interactables.push(item);
  };

  return pen;
}

// ---------------------------------------------------------------------------
// Architectural parts
// ---------------------------------------------------------------------------

// One tiled roof plane from (yTop, zTop) down to (yBottom, zBottom), zBottom > zTop.
function roofSlope(p, C, x, w, yTop, zTop, yBottom, zBottom, color) {
  const t = 0.13;
  const a = x - w / 2, b = x + w / 2;
  const len = Math.hypot(zBottom - zTop, yTop - yBottom);
  p.quad('roof', [a, yBottom + t, zBottom], [b, yBottom + t, zBottom], [b, yTop + t, zTop], [a, yTop + t, zTop], w, len, color);
  p.quad('wood', [a, yTop, zTop], [b, yTop, zTop], [b, yBottom, zBottom], [a, yBottom, zBottom], w, len, C.beam);
  p.quad('wood', [a, yBottom, zBottom], [b, yBottom, zBottom], [b, yBottom + t, zBottom], [a, yBottom + t, zBottom], w, t, C.beam);
  p.quad('wood', [b, yBottom, zBottom], [b, yTop, zTop], [b, yTop + t, zTop], [b, yBottom + t, zBottom], len, t, C.beam);
  p.quad('wood', [a, yTop, zTop], [a, yBottom, zBottom], [a, yBottom + t, zBottom], [a, yTop + t, zTop], len, t, C.beam);
  const n = Math.max(2, Math.round(w / 0.4));
  for (let i = 0; i < n; i++) {
    p.box('roof', a + ((i + 0.5) * w) / n, yBottom + 0.03, zBottom, 0.17, 0.15, 0.08, color);
  }
}

// Gable roof with its ridge along x. y is the wall-top height.
function gableRoof(p, C, x, y, z, w, d, rise, over, color, wallMat) {
  const pitch = rise / (d / 2);
  const fullW = w + over * 1.2;
  p.at(x, y, z, 0, () => {
    for (const ry of [0, PI]) {
      p.at(0, 0, 0, ry, () => {
        roofSlope(p, C, 0, fullW, rise, 0, -pitch * over, d / 2 + over, color);
        const e = w / 2;
        // Two half-gable quads make the triangular prism end.
        const wall = wallMat || 'plaster';
        const tint = wall === 'wood' ? C.lattice : C.plaster;
        p.quad(wall, [e, 0, d / 2], [e, 0, 0], [e, rise, 0], [e, rise / 2, d / 4], d / 2, rise, tint);
        p.quad(wall, [e, 0, 0], [e, 0, -d / 2], [e, rise / 2, -d / 4], [e, rise, 0], d / 2, rise, tint);
        p.box('wood', e + 0.03, 0, 0, 0.1, rise * 0.92, 0.14, C.beam);
        p.box('wood', e + 0.03, rise * 0.35, 0, 0.1, 0.12, d * 0.6, C.beam);
        p.box('roof', fullW / 2, rise + 0.05, 0, 0.16, 0.48, 0.46, color);
      });
    }
    p.box('roof', 0, rise + 0.04, 0, fullW, 0.24, 0.32, color);
    p.at(-fullW / 2, rise + 0.3, 0, 0, () => {
      p.cyl('roof', 0, 0, 0, 0.12, 0.12, fullW, 7, color);
    }, 0, -PI / 2);
  });
}

function latticeScreen(p, C, x, y, z, w, h) {
  const n = Math.max(3, Math.round(w / 0.14));
  for (let i = 0; i <= n; i++) p.box('wood', x - w / 2 + (i * w) / n, y, z, 0.045, h, 0.06, C.lattice);
  for (const k of [0, 0.5, 1]) p.box('wood', x, y + k * (h - 0.07), z - 0.02, w, 0.07, 0.07, C.beam);
}

function framedWindow(p, C, x, y, z, w, h, cell, frameColor) {
  const c = frameColor || C.beam;
  p.panel('glow', x, y, z + 0.04, w, h, cell, C.white);
  p.box('wood', x, y - 0.1, z + 0.05, w + 0.24, 0.1, 0.18, c);
  p.box('wood', x, y + h, z + 0.05, w + 0.24, 0.1, 0.14, c);
  p.box('wood', x - w / 2 - 0.05, y, z + 0.05, 0.1, h, 0.12, c);
  p.box('wood', x + w / 2 + 0.05, y, z + 0.05, 0.1, h, 0.12, c);
}

function railing(p, xa, xb, y, z, h, mat, color, gap) {
  const w = xb - xa;
  if (w <= 0.05) return;
  const x = (xa + xb) / 2;
  p.box(mat, x, y + h - 0.06, z, w, 0.07, 0.08, color);
  p.box(mat, x, y + 0.08, z, w, 0.05, 0.05, color);
  const n = Math.max(1, Math.round(w / gap));
  for (let i = 0; i <= n; i++) p.box(mat, xa + (i * w) / n, y, z, 0.04, h - 0.06, 0.04, color);
}

function noren(p, C, x, y, z, w, h, cell) {
  p.box('wood', x, y + h - 0.01, z, w + 0.3, 0.05, 0.05, C.pale);
  const sw = w / 4;
  for (let i = 0; i < 4; i++) {
    const sub = [cell[0] + i * 32, cell[1], 32, 128];
    p.at(x - w / 2 + sw * (i + 0.5), y + h, z, 0, () => {
      p.panel('sign', 0, -h, 0, sw - 0.03, h, sub, C.white);
    }, i % 2 ? 0.05 : -0.06);
  }
}

function signBoard(p, C, x, y, z, w, cell) {
  const h = w / 4;
  p.box('wood', x, y - 0.06, z, w + 0.16, h + 0.12, 0.1, C.beam);
  p.panel('sign', x, y, z + 0.08, w, h, cell, C.white);
}

function lantern(p, C, x, y, z, cell, size) {
  const s = size || 1;
  p.cyl('glow', x, y, z, 0.17 * s, 0.17 * s, 0.44 * s, 10, C.white, cell);
  p.cyl('paint', x, y - 0.05 * s, z, 0.11 * s, 0.17 * s, 0.05 * s, 10, C.dark);
  p.cyl('paint', x, y + 0.44 * s, z, 0.17 * s, 0.11 * s, 0.05 * s, 10, C.dark);
  p.box('paint', x, y + 0.48 * s, z, 0.02, 0.3, 0.02, C.dark);
}

function plant(p, C, x, z, scale, leaf, pot, y) {
  const s = scale;
  const g = y || 0;
  p.cyl('paint', x, g, z, 0.14 * s, 0.2 * s, 0.32 * s, 8, pot);
  p.cyl('paint', x, g + 0.3 * s, z, 0.16 * s, 0.3 * s, 0.26 * s, 7, leaf);
  p.cyl('paint', x, g + 0.56 * s, z, 0.3 * s, 0.1 * s, 0.34 * s, 7, leaf);
}

function shrub(p, x, z, r, color) {
  p.cyl('paint', x, 0, z, r * 0.75, r, r * 0.6, 8, color);
  p.cyl('paint', x, r * 0.6, z, r, r * 0.4, r * 0.7, 8, color);
}

function bench(p, C, id, x, z, y, ry, len, outItems) {
  p.at(x, y, z, ry, () => {
    for (let i = 0; i < 3; i++) p.box('wood', 0, 0.41, -0.15 + i * 0.16, len, 0.05, 0.13, C.furniture);
    for (let i = 0; i < 2; i++) p.box('wood', 0, 0.62 + i * 0.18, -0.25, len, 0.12, 0.04, C.furniture);
    for (const s of [-1, 1]) {
      p.box('paint', s * (len / 2 - 0.15), 0, 0, 0.06, 0.41, 0.4, C.dark);
      p.box('paint', s * (len / 2 - 0.15), 0.41, -0.28, 0.06, 0.5, 0.04, C.dark);
    }
    p.collider(0, 0, len, 0.5);
    const spread = Math.min(0.42, len / 4);
    const ids = [p.sit(id + '-left', -spread, 0.46, 0.02), p.sit(id + '-right', spread, 0.46, 0.02)];
    p.interact(id, 'sit', outItems || 'Sit on the bench', 0, 0.5, 0.2, 1.6, ids);
  });
}

function chair(p, C, id, x, y, z, ry) {
  let fullId = '';
  p.at(x, y, z, ry, () => {
    p.box('wood', 0, 0.42, 0, 0.42, 0.05, 0.42, C.furniture);
    for (const sx of [-1, 1]) {
      p.box('wood', sx * 0.18, 0, 0.17, 0.045, 0.42, 0.045, C.beam);
      p.box('wood', sx * 0.18, 0, -0.18, 0.045, 0.92, 0.045, C.beam);
    }
    p.box('wood', 0, 0.74, -0.18, 0.4, 0.16, 0.035, C.furniture);
    p.box('wood', 0, 0.58, -0.18, 0.36, 0.05, 0.03, C.furniture);
    p.box('paint', 0, 0.47, 0.01, 0.36, 0.025, 0.34, C.sakura);
    fullId = p.sit(id, 0, 0.49, 0.02);
  });
  return fullId;
}

function coffeeCup(p, C, x, y, z) {
  p.cyl('paint', x, y, z, 0.05, 0.085, 0.012, 10, C.ceramic);
  p.cyl('paint', x, y + 0.012, z, 0.03, 0.045, 0.065, 8, C.ceramic);
  p.cyl('paint', x, y + 0.074, z, 0.038, 0.038, 0.005, 8, C.coffee);
  p.box('paint', x + 0.055, y + 0.03, z, 0.03, 0.03, 0.012, C.ceramic);
}

function tableSet(p, C, id, x, z, y, kind) {
  const top = y + 0.72;
  if (kind === 'restaurant') {
    p.box('wood', x, top - 0.05, z, 0.85, 0.05, 0.85, C.furniture);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) p.box('wood', x + sx * 0.36, y, z + sz * 0.36, 0.06, 0.67, 0.06, C.beam);
    }
  } else {
    p.cyl('wood', x, top - 0.05, z, 0.42, 0.42, 0.05, 16, C.furniture);
    p.cyl('paint', x, y + 0.03, z, 0.035, 0.035, 0.64, 8, C.dark);
    p.cyl('paint', x, y, z, 0.26, 0.2, 0.03, 12, C.dark);
  }
  const ids = [
    chair(p, C, id + '-seat-a', x - 0.8, y, z, PI / 2),
    chair(p, C, id + '-seat-b', x + 0.8, y, z, -PI / 2)
  ];
  if (kind === 'cafe') {
    coffeeCup(p, C, x - 0.22, top, z + 0.05);
    coffeeCup(p, C, x + 0.22, top, z - 0.05);
    p.cyl('paint', x, top, z - 0.02, 0.035, 0.03, 0.11, 7, C.potBlue);
    p.cyl('paint', x, top + 0.11, z - 0.02, 0.03, 0.07, 0.09, 6, C.sakura);
  } else if (kind === 'pizza') {
    p.cyl('wood', x, top, z, 0.27, 0.27, 0.02, 16, C.pale);
    p.cyl('paint', x, top + 0.02, z, 0.24, 0.23, 0.025, 16, C.crust);
    p.cyl('paint', x, top + 0.045, z, 0.205, 0.205, 0.006, 16, C.cheese);
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      p.cyl('paint', x + Math.sin(a) * 0.13, top + 0.05, z + Math.cos(a) * 0.13, 0.032, 0.032, 0.006, 7, i % 3 ? C.tomato : C.leaf);
    }
  } else {
    for (const s of [-1, 1]) {
      p.cyl('paint', x + s * 0.24, top, z, 0.06, 0.125, 0.09, 12, C.red);
      p.cyl('paint', x + s * 0.24, top + 0.086, z, 0.11, 0.11, 0.008, 12, C.crust);
      p.cyl('paint', x + s * 0.24 + 0.03, top + 0.094, z + 0.03, 0.035, 0.035, 0.008, 8, C.cheese);
      p.box('wood', x + s * 0.24, top, z + 0.2, 0.02, 0.012, 0.22, C.beam);
      p.cyl('paint', x + s * 0.3, top, z - 0.24, 0.03, 0.035, 0.08, 8, C.ceramic);
    }
  }
  p.collider(x, z, 0.7, 0.7);
  p.interact(id, 'sit', 'Sit together', x, y + 0.7, z, 1.7, ids);
}

function counterWithShelves(p, C, x, back, y, w) {
  const z = back + 1.9;
  p.box('wood', x, y, z, w, 0.95, 0.5, C.lattice);
  p.box('wood', x, y + 0.95, z + 0.03, w + 0.12, 0.07, 0.66, C.pale);
  const ribs = Math.max(4, Math.round(w / 0.3));
  for (let i = 0; i <= ribs; i++) p.box('wood', x - w / 2 + (i * w) / ribs, y, z + 0.27, 0.04, 0.93, 0.04, C.beam);
  const colours = [C.ceramic, C.potBlue, C.sakura, C.teal, C.crust];
  for (let r = 0; r < 2; r++) {
    const sy = y + 1.35 + r * 0.45;
    p.box('wood', x, sy, back + 0.36, w, 0.05, 0.3, C.furniture);
    const n = Math.floor(w / 0.28);
    for (let i = 0; i < n; i++) {
      const h = 0.13 + ((i * 7 + r * 3) % 4) * 0.035;
      p.cyl('paint', x - w / 2 + 0.16 + i * 0.28, sy + 0.05, back + 0.36, 0.055, 0.045, h, 6, colours[(i + r * 2) % 5]);
    }
  }
  p.collider(x, z, w + 0.1, 0.66);
  return z;
}

// Shared open-front machiya shell for the three shops.
function machiyaShell(p, C, W, D, o) {
  const w = W - 1;
  const d = D - 2;
  const back = -D / 2 + 0.2;
  const front = back + d;
  const cz = (back + front) / 2;
  const gh = 3;
  const uh = o.storeys >= 2 ? 2.5 : 1.3;
  const upperY = gh + 0.16;
  const top = upperY + uh;
  const floor = 0.1;
  const open = w * o.open;
  const side = (w - open) / 2;

  p.box('paint', 0, 0, cz, w + 0.24, 0.06, d + 0.24, C.stone);
  p.box('wood', 0, 0.06, cz, w - 0.1, 0.04, d - 0.1, C.floor);
  p.box('paint', 0, 0, front + 0.96, w + 0.24, 0.035, 1.66, C.paving);
  p.surface(0, cz, w, d, floor);

  p.box('plaster', 0, 0.06, back + 0.1, w, gh, 0.2, C.plaster);
  p.collider(0, back + 0.1, w, 0.3);
  for (const s of [-1, 1]) {
    p.box('plaster', s * (w / 2 - 0.1), 0.06, cz, 0.2, gh, d, C.plaster);
    p.box('wood', s * (w / 2 + 0.02), 0.06, cz, 0.08, 1.1, d - 0.1, C.lattice);
    p.box('wood', s * (w / 2 - 0.23), floor, cz, 0.05, 0.85, d - 0.4, C.furniture);
    p.box('wood', s * (w / 2 - 0.08), 0, front - 0.06, 0.24, top, 0.24, C.beam);
    p.box('wood', s * (w / 2 - 0.08), 0, back + 0.06, 0.24, top, 0.24, C.beam);
    p.collider(s * (w / 2 - 0.1), cz, 0.3, d);
    // Koshi front beside the open entrance.
    const sx = s * (open + side) / 2;
    p.box('wood', sx, 0.06, front - 0.1, side, 0.7, 0.12, C.lattice);
    latticeScreen(p, C, sx, 0.76, front - 0.08, side - 0.1, 1.84);
    p.box('wood', (s * open) / 2, 0.06, front - 0.08, 0.16, 2.56, 0.18, C.beam);
    p.collider(sx, front - 0.1, side, 0.25);
  }
  p.box('wood', 0, 2.6, front - 0.08, w, 0.4, 0.2, C.beam);
  p.box('wood', 0, gh, cz, w + 0.1, 0.16, d + 0.1, C.lattice);
  for (let i = 1; i < 4; i++) p.box('wood', 0, gh - 0.14, back + (d * i) / 4, w - 0.4, 0.14, 0.14, C.beam);

  // Upper storey.
  p.box('plaster', 0, upperY, cz, w, uh, d, C.plaster);
  p.box('wood', 0, top - 0.18, cz, w + 0.08, 0.18, d + 0.08, C.beam);
  const wh = uh > 2 ? 1.25 : 0.55;
  const wy = upperY + (uh - wh) / 2 + 0.05;
  const ww = w * 0.25;
  for (const s of [-1, 1]) {
    framedWindow(p, C, s * w * 0.31, wy, front, ww, wh, GLOW.shoji);
    if (uh > 2) railing(p, s * w * 0.31 - ww / 2 - 0.1, s * w * 0.31 + ww / 2 + 0.1, wy - 0.05, front + 0.24, 0.45, 'wood', C.beam, 0.16);
    p.box('wood', s * w * 0.155, upperY, front + 0.01, 0.13, uh - 0.1, 0.1, C.beam);
    p.at((s * w) / 2, 0, cz, (s * PI) / 2, () => {
      framedWindow(p, C, d * 0.2, wy, 0, 1.2, wh, GLOW.warm);
      p.box('wood', -d * 0.08, upperY, 0.01, 0.12, uh, 0.08, C.beam);
    });
  }
  framedWindow(p, C, 0, wy, front, w * 0.2, wh, GLOW.koshi);
  p.at(0, 0, back, PI, () => {
    framedWindow(p, C, 0, wy, 0, 1.6, wh, GLOW.warm);
    p.box('wood', -w * 0.28, 0.1, 0.03, 0.95, 2.05, 0.08, C.lattice);
  });

  roofSlope(p, C, 0, w + 0.7, gh + 0.45, front, gh - 0.1, front + 1.35, o.roof);
  p.box('roof', 0, gh + 0.5, front + 0.05, w + 0.7, 0.16, 0.16, o.roof);
  gableRoof(p, C, 0, top, cz, w, d, d * 0.21, 0.7, o.roof);

  signBoard(p, C, 0, 3.3, front + 0.8, Math.min(3.2, w * 0.5), o.sign);
  noren(p, C, 0, 1.82, front + 0.12, Math.min(open * 0.82, 4.4), 0.74, o.noren);
  for (const s of [-1, 1]) lantern(p, C, s * (open / 2 + 0.25), 2.16, front + 1.02, o.lantern);
  lantern(p, C, 0, 2.15, cz + 0.3, GLOW.lanternWhite, 1.15);
  // Lit paper screens on the interior back wall.
  for (const s of [-1, 1]) framedWindow(p, C, s * w * 0.38, 1.1, back + 0.2, w * 0.12, 1.3, GLOW.shoji);

  return { w, d, back, front, cz, floor, open };
}

function chalkboard(p, C, x, z, label) {
  p.at(x, 0.04, z, 0, () => {
    p.box('wood', 0, 0, -0.03, 0.68, 0.98, 0.04, C.furniture);
    p.panel('sign', 0, 0.28, 0.01, 0.62, 0.66, SIGN.chalk, C.white);
  }, -0.16);
  p.at(x, 0.04, z - 0.34, 0, () => {
    p.box('wood', 0, 0, 0, 0.64, 0.94, 0.03, C.furniture);
  }, 0.16);
  p.interact('menu', 'read', label, x, 0.8, z, 1.4);
}

// ---------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------

function buildCafe(p, C, W, D, storeys) {
  const s = machiyaShell(p, C, W, D, {
    storeys, open: 0.68, roof: C.slate, sign: SIGN.cafe, noren: SIGN.norenCafe, lantern: GLOW.lanternWhite
  });
  const tx = Math.max(1.5, s.w * 0.21);
  const tz = s.front - 1.6;
  tableSet(p, C, 'table-1', -tx, tz, s.floor, 'cafe');
  tableSet(p, C, 'table-2', tx, tz, s.floor, 'cafe');
  const cw = s.w * 0.58;
  const z = counterWithShelves(p, C, 0, s.back, s.floor, cw);
  const top = s.floor + 1.02;
  p.box('paint', -cw * 0.3, top, z, 0.55, 0.4, 0.4, C.steel);
  p.box('paint', -cw * 0.3, top + 0.4, z, 0.6, 0.05, 0.44, C.red);
  p.box('paint', -cw * 0.3, top + 0.16, z + 0.22, 0.3, 0.05, 0.08, C.dark);
  coffeeCup(p, C, -cw * 0.3, top, z + 0.28);
  coffeeCup(p, C, cw * 0.05, top, z + 0.1);
  p.box('paint', cw * 0.32, top, z, 0.5, 0.03, 0.36, C.ceramic);
  for (let i = 0; i < 3; i++) p.cyl('paint', cw * 0.32 - 0.16 + i * 0.16, top + 0.03, z, 0.06, 0.055, 0.08, 8, i % 2 ? C.cheese : C.sakura);
  p.interact('counter', 'order', 'Order coffee', 0, 1, z + 0.7, 1.7);

  // Vending machine.
  const vx = s.w / 2 - 0.62;
  const vz = s.front + 0.5;
  p.box('paint', vx, 0.04, vz, 0.98, 1.84, 0.7, C.red);
  p.panel('sign', vx, 0.12, vz + 0.38, 0.92, 1.7, SIGN.vending, C.white);
  p.collider(vx, vz, 0.98, 0.7);
  p.interact('vending', 'vending', 'Buy a drink', vx, 1, vz + 0.6, 1.3);

  chalkboard(p, C, -s.open / 2 + 0.1, s.front + 1.4, 'Read the cafe menu');
  bench(p, C, 'bench', -(s.w / 2 - 0.85), s.front + 0.4, 0.035, 0, 1.4);
  plant(p, C, s.open / 2 - 0.1, s.front + 0.45, 1, C.leaf, C.pot);
  plant(p, C, s.open / 2 - 0.15, s.front + 1.0, 0.75, C.sakura, C.potBlue);
  plant(p, C, -s.open / 2 + 0.1, s.front + 0.45, 0.9, C.leafDark, C.potBlue);
}

function buildPizza(p, C, W, D, storeys) {
  const s = machiyaShell(p, C, W, D, {
    storeys, open: 0.6, roof: C.terracotta, sign: SIGN.pizza, noren: SIGN.norenPizza, lantern: GLOW.lanternRed
  });
  tableSet(p, C, 'table-1', s.w * 0.2, s.front - 1.7, s.floor, 'pizza');
  const cw = s.w * 0.44;
  const z = counterWithShelves(p, C, s.w * 0.16, s.back, s.floor, cw);
  p.cyl('wood', s.w * 0.16, s.floor + 1.02, z, 0.24, 0.24, 0.02, 14, C.pale);
  p.cyl('paint', s.w * 0.16, s.floor + 1.04, z, 0.21, 0.2, 0.03, 14, C.crust);
  p.cyl('paint', s.w * 0.16, s.floor + 1.07, z, 0.17, 0.17, 0.006, 14, C.tomato);
  p.interact('counter', 'order', 'Order a pizza', s.w * 0.16, 1, z + 0.7, 1.7);

  // Stone oven made of stacked tapered cylinders.
  const ox = -s.w * 0.28;
  const oz = s.back + 1.35;
  p.cyl('paint', ox, s.floor, oz, 0.95, 0.95, 0.85, 14, C.stone);
  p.cyl('paint', ox, s.floor + 0.85, oz, 0.92, 0.82, 0.42, 14, C.brick);
  p.cyl('paint', ox, s.floor + 1.27, oz, 0.82, 0.42, 0.32, 14, C.brick);
  p.cyl('paint', ox, s.floor + 1.59, oz, 0.17, 0.15, 1.32, 10, C.dark);
  p.box('paint', ox, s.floor + 0.84, oz + 0.86, 0.78, 0.56, 0.18, C.stone);
  p.panel('glow', ox, s.floor + 0.92, oz + 0.98, 0.52, 0.36, [330, 20, 40, 50], C.cheese);
  p.collider(ox, oz, 1.9, 1.9);
  p.interact('oven', 'look', 'Watch the stone oven', ox, 1, oz + 1.2, 1.5);
  for (let i = 0; i < 5; i++) {
    p.at(-s.w * 0.42, s.floor + 0.08 + Math.floor(i / 3) * 0.15, s.cz + (i % 3) * 0.17, 0, () => {
      p.cyl('wood', 0, 0, 0, 0.08, 0.08, 0.5, 7, C.furniture);
    }, 0, -PI / 2);
  }

  chalkboard(p, C, -s.open / 2 - 0.3, s.front + 1.35, 'Read the pizza menu');
  plant(p, C, s.open / 2 + 0.3, s.front + 0.5, 1.05, C.leaf, C.pot);
  plant(p, C, s.w / 2 - 0.5, s.front + 0.5, 0.85, C.leafDark, C.pot);
  plant(p, C, -s.w / 2 + 0.5, s.front + 0.5, 1, C.leaf, C.potBlue);
}

function buildRestaurant(p, C, W, D, storeys) {
  const s = machiyaShell(p, C, W, D, {
    storeys, open: 0.5, roof: C.moss, sign: SIGN.restaurant, noren: SIGN.norenRestaurant, lantern: GLOW.lanternRed
  });
  tableSet(p, C, 'table-1', -s.w * 0.18, s.front - 1.7, s.floor, 'restaurant');
  const cw = s.w * 0.6;
  const z = counterWithShelves(p, C, 0, s.back, s.floor, cw);
  for (let i = 0; i < 4; i++) {
    const x = -cw * 0.38 + (i * cw * 0.76) / 3;
    p.cyl('wood', x, s.floor + 0.55, z + 0.72, 0.17, 0.17, 0.06, 10, C.furniture);
    p.cyl('paint', x, s.floor, z + 0.72, 0.14, 0.03, 0.55, 8, C.dark);
  }
  for (let i = 0; i < 3; i++) p.cyl('paint', -cw * 0.25 + i * cw * 0.25, s.floor + 1.02, z, 0.07, 0.13, 0.09, 10, C.red);
  p.interact('counter', 'order', 'Order dinner', 0, 1, z + 1.1, 1.8);
  chalkboard(p, C, s.open / 2 + 0.3, s.front + 1.35, 'Read the dinner menu');
  bench(p, C, 'bench', -(s.w / 2 - 1), s.front + 0.4, 0.035, 0, 1.5);
  plant(p, C, s.w / 2 - 0.5, s.front + 0.5, 1.15, C.leafDark, C.potBlue);
  plant(p, C, s.open / 2 + 0.15, s.front + 0.45, 0.8, C.leaf, C.pot);
}

function buildHotel(p, C, W, D, storeys) {
  const floors = Math.max(3, storeys);
  const fh = 3.1;
  const w = W - 1;
  const back = -D / 2 + 0.4;
  const front = D / 2 - 2.7;
  const d = front - back;
  const cz = (front + back) / 2;
  const top = 0.2 + floors * fh;
  p.box('paint', 0, 0, cz, w + 0.3, 0.2, d + 0.3, C.stone);
  p.box('paint', 0, 0, front + 1.38, 5, 0.05, 2.4, C.paving);
  p.box('plaster', 0, 0.2, cz, w, top - 0.2, d, C.cream);
  p.collider(0, cz, w + 0.3, d + 0.3);

  let bays = Math.max(5, Math.round(w / 2.7));
  if (bays % 2 === 0) bays += 1;
  const mid = (bays - 1) / 2;
  const bw = w / bays;
  for (const s of [-1, 1]) {
    for (const z of [front - 0.08, back + 0.08]) p.box('wood', s * (w / 2 - 0.08), 0.2, z, 0.26, top - 0.2, 0.26, C.beam);
    p.box('wood', s * (w / 2 + 0.01), 0.2, cz, 0.08, 1.2, d - 0.2, C.lattice);
  }
  for (let f = 0; f < floors; f++) {
    const y = 0.2 + f * fh;
    p.box('wood', 0, y + fh - 0.16, cz, w + 0.08, 0.16, d + 0.08, C.beam);
    if (f > 0) roofSlope(p, C, 0, w + 0.6, y + 0.45, front, y + 0.02, front + 0.95, C.indigo);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + bw * (i + 0.5);
      if (i > 0) p.box('wood', x - bw / 2, y, front + 0.01, 0.12, fh - 0.1, 0.1, C.beam);
      if (f === 0 && Math.abs(i - mid) > 0) {
        framedWindow(p, C, x, 0.85, front, bw - 0.5, 1.6, GLOW.koshi);
        p.box('wood', x, 0.2, front + 0.02, bw - 0.14, 0.55, 0.08, C.lattice);
      } else if (f > 0 && !(f === 1 && i === mid)) {
        framedWindow(p, C, x, y + 0.95, front, bw - 0.55, 1.45, (i + f) % 3 === 0 ? GLOW.warm : GLOW.shoji);
        railing(p, x - bw / 2 + 0.16, x + bw / 2 - 0.16, y + 0.8, front + 0.32, 0.55, 'wood', C.beam, 0.17);
      }
    }
    p.at(0, 0, back, PI, () => {
      for (let i = 0; i < bays; i += 2) framedWindow(p, C, -w / 2 + bw * (i + 0.5), y + 0.95, 0, bw - 0.9, 1.3, GLOW.warm);
    });
    for (const s of [-1, 1]) {
      p.at((s * w) / 2, 0, cz, (s * PI) / 2, () => {
        for (const k of [-1, 1]) framedWindow(p, C, k * d * 0.24, y + 1.15, 0.03, 1.3, 1.2, f === 1 ? GLOW.warm : GLOW.shoji);
      });
    }
  }
  gableRoof(p, C, 0, top, cz, w, d, d * 0.22, 0.85, C.indigo);
  signBoard(p, C, 0, 0.2 + fh + 1.05, front + 0.14, Math.max(2.4, Math.min(4, bw * 1.15)), SIGN.hotel);

  // Entrance with canopy, noren and lanterns.
  const dw = Math.min(2.4, bw - 0.3);
  framedWindow(p, C, 0, 0.3, front, dw, 2.25, GLOW.koshi);
  p.box('paint', 0, 0.05, front + 0.5, 2.8, 0.13, 0.8, C.stone);
  for (const s of [-1, 1]) {
    p.box('wood', s * 1.7, 0, front + 2.25, 0.2, 2.75, 0.2, C.beam);
    p.box('paint', s * 1.7, 0, front + 2.25, 0.34, 0.16, 0.34, C.stone);
    p.box('wood', s * 1.7, 2.6, front + 1.3, 0.16, 0.18, 2.1, C.beam);
    lantern(p, C, s * 1.2, 2.02, front + 2.25, GLOW.lanternWhite, 1.1);
    plant(p, C, s * 2.3, front + 0.7, 1.3, C.leafDark, C.potBlue);
    plant(p, C, s * 2.35, front + 1.4, 0.95, C.sakura, C.pot);
    p.collider(s * 1.7, front + 2.25, 0.34, 0.34);
  }
  p.box('wood', 0, 2.6, front + 2.25, 3.6, 0.2, 0.18, C.beam);
  p.at(0, 2.78, front + 1.45, PI / 2, () => gableRoof(p, C, 0, 0, 0, 2, 3.5, 0.75, 0.3, C.indigo, 'wood'));
  noren(p, C, 0, 1.85, front + 0.25, dw, 0.7, SIGN.norenHotel);
  p.interact('entrance', 'enter', 'Hotel reception', 0, 1, front + 1, 1.8);
  bench(p, C, 'bench', -w / 2 + 1.5, front + 0.7, 0, 0, 1.7);
  for (let i = 0; i < 3; i++) shrub(p, w / 2 - 0.9 - i * 0.85, front + 0.6, 0.42, i % 2 ? C.sakura : C.leaf);
}

function picketFence(p, C, xa, xb, z) {
  const w = xb - xa;
  if (w < 0.2) return;
  const x = (xa + xb) / 2;
  p.box('wood', x, 0.25, z - 0.03, w, 0.07, 0.04, C.lattice);
  p.box('wood', x, 0.7, z - 0.03, w, 0.07, 0.04, C.lattice);
  const n = Math.max(1, Math.round(w / 0.24));
  for (let i = 0; i <= n; i++) p.box('wood', xa + (i * w) / n, 0, z, 0.1, i % 2 ? 0.88 : 0.96, 0.03, C.pale);
  p.collider(x, z, w, 0.16);
}

function buildHouse(p, C, W, D, o) {
  const s = o.flip;
  const w = W - 2;
  const d = Math.min(D * 0.62, D - 2.8);
  const back = -D / 2 + 0.6;
  const front = back + d;
  const cz = (back + front) / 2;
  const uw = w - 0.5;
  const ud = d - 0.5;
  const upper = 3.2;
  const top = 5.7;
  p.box('paint', 0, 0, cz, w + 0.12, 0.25, d + 0.12, C.stone);
  p.box('plaster', 0, 0.25, cz, w, 2.95, d, o.wall);
  p.box('wood', 0, 3.15, cz, w + 0.1, 0.13, d + 0.1, C.beam);
  p.box('plaster', 0, upper, cz, uw, top - upper, ud, o.wall);
  p.box('wood', 0, top - 0.16, cz, uw + 0.08, 0.16, ud + 0.08, C.beam);
  p.collider(0, cz, w + 0.12, d + 0.12);
  for (const ry of [0, PI]) {
    p.at(0, 0, cz, ry, () => roofSlope(p, C, 0, w + 0.8, 3.45, d / 2 - 0.25, 2.92, d / 2 + 0.7, o.roof));
  }
  gableRoof(p, C, 0, top, cz, uw, ud, ud * 0.27, 0.7, o.roof);
  for (const k of [-1, 1]) {
    p.box('wood', k * (w / 2 - 0.07), 0.25, front - 0.07, 0.2, 2.9, 0.2, C.beam);
    p.box('wood', k * (w / 2 - 0.07), 0.25, back + 0.07, 0.2, 2.9, 0.2, C.beam);
    p.box('wood', k * (uw / 2 - 0.07), upper, front - 0.32, 0.18, top - upper, 0.18, C.beam);
    p.box('wood', k * (w / 2 + 0.01), 0.25, cz, 0.08, 1.05, d - 0.25, C.lattice);
  }

  // Sliding genkan door and ground-floor window.
  const doorX = s * w * 0.25;
  framedWindow(p, C, doorX, 0.3, front, 1.6, 2.1, GLOW.koshi);
  p.box('paint', doorX, 0, front + 0.4, 2, 0.15, 0.7, C.stone);
  lantern(p, C, doorX + s * 1.08, 1.9, front + 0.3, GLOW.lanternWhite, 0.75);
  p.interact('door', 'enter', 'Knock on the door', doorX, 1, front + 0.9, 1.5);
  const winX = -s * w * 0.22;
  framedWindow(p, C, winX, 0.95, front, w * 0.34, 1.35, GLOW.warm);
  p.box('wood', winX, 0.25, front + 0.02, w * 0.42, 0.55, 0.07, C.lattice);
  for (const k of [-1, 1]) {
    const x = k * uw * 0.25;
    framedWindow(p, C, x, 4.1, front - 0.25, uw * 0.29, 1.15, k === s ? GLOW.shoji : GLOW.warm);
    railing(p, x - uw * 0.17, x + uw * 0.17, 3.98, front - 0.02, 0.45, 'wood', C.beam, 0.16);
    p.at((k * w) / 2, 0, cz, (k * PI) / 2, () => {
      framedWindow(p, C, k * d * 0.15, 1.45, 0.02, 1.1, 1, GLOW.warm);
      framedWindow(p, C, -k * d * 0.1, 4.15, -0.25, 1.1, 1, GLOW.shoji);
    });
  }
  p.at(0, 0, back, PI, () => {
    framedWindow(p, C, -w * 0.2, 1.3, 0, 1.5, 1, GLOW.warm);
    framedWindow(p, C, w * 0.2, 4.15, -0.25, 1.3, 1, GLOW.warm);
    p.box('paint', w * 0.25, 0.1, 0.28, 0.85, 0.62, 0.32, C.concrete);
    p.at(w * 0.25 - 0.1, 0.41, 0.44, 0, () => p.cyl('paint', 0, 0, 0, 0.23, 0.23, 0.02, 12, C.dark), PI / 2);
  });

  // Garden.
  const fz = D / 2 - 0.2;
  const edge = W / 2 - 0.2;
  picketFence(p, C, -edge, doorX - 0.8, fz);
  picketFence(p, C, doorX + 0.8, edge, fz);
  const gardenLen = fz - front;
  for (const k of [-1, 1]) {
    p.at(k * edge, 0, (fz + front) / 2, PI / 2, () => picketFence(p, C, -gardenLen / 2, gardenLen / 2, 0));
    p.box('wood', doorX + k * 0.8, 0, fz, 0.18, 1.25, 0.18, C.beam);
    p.box('roof', doorX + k * 0.8, 1.25, fz, 0.28, 0.08, 0.28, o.roof);
  }
  p.panel('sign', doorX - s * 0.8, 0.95, fz + 0.12, 0.32, 0.16, o.name, C.white);
  const stones = Math.max(2, Math.floor((gardenLen - 0.8) / 0.55));
  for (let i = 0; i < stones; i++) {
    p.cyl('paint', doorX + (i % 2 ? 0.14 : -0.14), 0, front + 1.05 + i * 0.55, 0.25, 0.23, 0.04, 8, C.stone);
  }
  const mx = doorX - s * 1.15;
  p.box('paint', mx, 0, fz + 0.12, 0.07, 0.95, 0.07, C.dark);
  p.box('paint', mx, 0.95, fz + 0.12, 0.34, 0.28, 0.26, C.red);
  p.box('paint', mx, 1.14, fz + 0.26, 0.24, 0.03, 0.02, C.dark);
  p.box('paint', mx, 1.23, fz + 0.12, 0.38, 0.03, 0.3, C.red);
  p.interact('mailbox', 'mailbox', 'Check the mailbox', mx, 1, fz + 0.3, 1.2);
  shrub(p, -s * (edge - 0.7), front + 0.75, 0.5, C.sakura);
  shrub(p, -s * (edge - 1.7), front + 0.65, 0.38, C.leaf);
  shrub(p, -s * (edge - 0.65), fz - 0.55, 0.36, C.leafDark);
  plant(p, C, doorX - s * 1.15, front + 0.35, 0.9, C.leaf, C.potBlue);
  plant(p, C, winX, front + 0.35, 0.7, C.sakura, C.pot);
}

function buildSchool(p, C, W, D) {
  const w = W - 1;
  const back = -D / 2 + 0.5;
  const front = D / 2 - 4.3;
  const d = front - back;
  const cz = (front + back) / 2;
  const deck = 3.6;
  const top = 7;
  const edge = front + 1.9;
  p.box('paint', 0, 0, cz + 0.95, w + 0.3, 0.12, d + 2.1, C.concrete);
  p.surface(0, front + 1, w + 0.3, 2, 0.12);
  p.box('plaster', 0, 0.1, cz, w, top - 0.1, d, C.plaster);
  p.collider(0, cz, w, d);
  p.box('wood', 0, 0.12, cz, w + 0.08, 0.6, d + 0.08, C.lattice);
  p.box('wood', 0, top - 0.2, cz, w + 0.08, 0.2, d + 0.08, C.beam);

  let bays = Math.max(5, Math.round(w / 3.1));
  if (bays % 2 === 0) bays += 1;
  const mid = (bays - 1) / 2;
  const bw = w / bays;
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + bw * (i + 0.5);
    if (i === mid) {
      framedWindow(p, C, x, 0.16, front + 0.04, Math.min(2.4, bw - 0.3), 2.3, GLOW.warm);
    } else {
      framedWindow(p, C, x, 1, front, bw - 0.45, 1.75, i % 4 === 1 ? GLOW.warm : GLOW.cool, C.pale);
      p.box('paint', x, 0.12, front + 0.35, bw - 0.9, 0.3, 0.34, C.brick);
      for (let k = -1; k < 2; k++) p.cyl('paint', x + k * bw * 0.2, 0.42, front + 0.35, 0.18, 0.1, 0.24, 6, k ? C.leaf : C.sakura);
    }
    if (i % 3 === 1) {
      framedWindow(p, C, x, deck + 0.06, front, 1.6, 2.1, GLOW.koshi);
    } else {
      framedWindow(p, C, x, deck + 0.85, front, bw - 0.45, 1.65, i % 4 === 2 ? GLOW.warm : GLOW.cool, C.pale);
    }
    p.at(0, 0, back, PI, () => {
      framedWindow(p, C, x, 1, 0, bw - 0.45, 1.75, GLOW.cool, C.pale);
      framedWindow(p, C, x, deck + 0.85, 0, bw - 0.45, 1.65, i % 3 ? GLOW.cool : GLOW.warm, C.pale);
    });
  }
  for (let i = 0; i <= bays; i++) {
    const x = Math.max(-w / 2 + 0.1, Math.min(w / 2 - 0.1, -w / 2 + bw * i));
    p.box('wood', x, 0.12, edge - 0.12, 0.18, top - 0.12, 0.18, C.beam);
    p.box('wood', x, 0.12, front + 0.02, 0.16, top - 0.2, 0.1, C.beam);
  }
  for (const s of [-1, 1]) {
    p.box('wood', s * (w / 2 - 0.1), 0.12, edge - 0.12, 0.18, top - 0.12, 0.18, C.beam);
    shrub(p, s * (w / 2 - 1.2), edge + 0.7, 0.5, s < 0 ? C.sakura : C.leaf);
    plant(p, C, s * 2.2, edge + 0.5, 1.2, C.leafDark, C.potBlue);
  }
  // Second-floor corridor deck, railing and external staircase.
  p.box('paint', 0, deck - 0.18, (front + edge) / 2, w, 0.18, edge - front, C.concrete);
  p.surface(0, (front + edge) / 2, w, edge - front, deck);
  railing(p, -w / 2 + 0.2, w / 2 - 0.2, deck, edge - 0.15, 0.95, 'paint', C.railGreen, 0.22);
  const stairX = w / 2 - 1.1;
  for (let i = 0; i < 12; i++) {
    p.box('paint', stairX, 0.12 + i * ((deck - 0.12) / 12), edge + 2.6 - i * 0.24, 1.6, 0.14, 0.3, C.concrete);
  }
  p.box('paint', stairX - 0.85, 0, edge + 1.2, 0.08, deck, 3.2, C.railGreen);
  p.box('paint', stairX + 0.85, 0, edge + 1.2, 0.08, deck, 3.2, C.railGreen);
  gableRoof(p, C, 0, top, cz, w, d, d * 0.24, 0.9, C.slate);
  signBoard(p, C, 0, deck + 1.9, front + 0.16, 4.2, SIGN.school);
  // Covered entrance.
  for (const s of [-1, 1]) p.box('wood', s * 1.8, 0, edge + 0.9, 0.2, 2.9, 0.2, C.beam);
  p.box('wood', 0, 2.9, edge + 0.9, 4, 0.2, 0.18, C.beam);
  p.at(0, 3.1, edge + 0.45, PI / 2, () => gableRoof(p, C, 0, 0, 0, 1.9, 4.2, 0.7, 0.3, C.slate, 'wood'));
  lantern(p, C, -1.2, 2.25, edge + 0.9, GLOW.lanternWhite, 1);
  lantern(p, C, 1.2, 2.25, edge + 0.9, GLOW.lanternWhite, 1);
  bench(p, C, 'bench', -w / 2 + 2.4, edge + 1.1, 0, 0, 1.8);
  p.interact('entrance', 'enter', 'School entrance', 0, 1, edge + 0.8, 2);
}

function buildStation(p, C, W, D) {
  const w = W - 2;
  const back = -D / 2 + 0.5;
  const front = back + 4.6;
  const cz = (back + front) / 2;
  const platformZ = front + 2.2;
  p.box('paint', 0, 0, platformZ, w + 4, 0.55, 4.6, C.concrete);
  p.surface(0, platformZ, w + 4, 4.6, 0.55);
  p.box('paint', 0, 0.5, platformZ + 1.95, w + 4, 0.07, 0.45, C.yellow);
  p.box('plaster', 0, 0.55, cz, w, 3.1, front - back, C.cream);
  p.collider(0, cz, w, front - back);
  gableRoof(p, C, 0, 3.65, cz, w, front - back, 1.5, 0.8, C.slate);
  for (let i = 0; i < 5; i++) {
    const x = -w / 2 + (i + 0.5) * (w / 5);
    if (i === 2) framedWindow(p, C, x, 0.65, front, 2.2, 2.4, GLOW.koshi);
    else framedWindow(p, C, x, 1.5, front, 2.2, 1.5, i % 2 ? GLOW.warm : GLOW.shoji);
  }
  signBoard(p, C, 0, 3.0, front + 0.16, 4.6, SIGN.station);
  p.panel('sign', -w / 2 + 1.6, 1.35, front + 0.1, 1.1, 1.1, SIGN.timetable, C.white);
  p.panel('sign', w / 2 - 1.6, 2.0, front + 0.1, 1.0, 1.0, SIGN.clock, C.white);
  // Platform canopy on pillars.
  for (let i = 0; i <= 4; i++) {
    const x = -w / 2 - 1 + i * ((w + 2) / 4);
    p.box('wood', x, 0.55, platformZ + 1.7, 0.18, 3.0, 0.18, C.beam);
    p.collider(x, platformZ + 1.7, 0.3, 0.3);
  }
  p.at(0, 3.55, platformZ + 0.7, 0, () => {
    roofSlope(p, C, 0, w + 3, 0.55, -2.4, 0, 2.2, C.indigo);
  });
  bench(p, C, 'bench-a', -4.5, platformZ + 0.4, 0.55, 0, 2.2);
  bench(p, C, 'bench-b', 4.5, platformZ + 0.4, 0.55, 0, 2.2);
  lantern(p, C, -2, 2.7, platformZ + 1.7, GLOW.lanternRed, 1);
  lantern(p, C, 2, 2.7, platformZ + 1.7, GLOW.lanternRed, 1);
  // Track bed, sleepers and rails in front of the platform.
  const trackZ = platformZ + 4.4;
  p.box('paint', 0, 0, trackZ, w + 26, 0.18, 3.4, C.gravel);
  for (let x = -w / 2 - 12; x <= w / 2 + 12; x += 0.9) {
    p.box('wood', x, 0.18, trackZ, 0.32, 0.09, 2.4, C.beam);
  }
  for (const s of [-0.75, 0.75]) p.box('paint', 0, 0.27, trackZ + s, w + 26, 0.09, 0.1, C.steel);
  p.interact('platform', 'look', 'Station platform', 0, 1.2, platformZ, 2.4);
}

function buildBusStand(p, C, W, D) {
  p.box('paint', 0, 0, 0.6, W + 1.6, 0.12, D + 1.8, C.paving);
  p.surface(0, 0.6, W + 1.6, D + 1.8, 0.12);
  for (const s of [-1, 1]) {
    p.box('wood', s * (W / 2 - 0.15), 0.12, -0.7, 0.16, 2.5, 0.16, C.beam);
    p.box('wood', s * (W / 2 - 0.15), 0.12, 1.1, 0.16, 2.5, 0.16, C.beam);
    p.collider(s * (W / 2 - 0.15), -0.7, 0.28, 0.28);
    p.collider(s * (W / 2 - 0.15), 1.1, 0.28, 0.28);
    latticeScreen(p, C, s * (W / 2 - 0.15), 0.5, 0.2, 1.8, 1.7);
  }
  p.at(0, 2.62, 0.2, 0, () => gableRoof(p, C, 0, 0, 0, W + 0.7, 2.6, 0.55, 0.35, C.moss, 'wood'));
  bench(p, C, 'bench', 0, -0.25, 0.12, 0, Math.max(1.8, W - 1.2));
  signBoard(p, C, 0, 1.95, 1.32, 2.2, SIGN.bus);
  p.panel('sign', W / 2 - 0.75, 0.95, 1.18, 0.85, 0.85, SIGN.timetable, C.white);
  lantern(p, C, 0, 1.95, 0.9, GLOW.lanternWhite, 0.9);
  plant(p, C, -W / 2 - 0.5, 1.2, 1.1, C.sakura, C.pot);
  plant(p, C, W / 2 + 0.5, 1.2, 1.1, C.leaf, C.potBlue);
  p.interact('bus', 'ride', 'Take the bus', 0, 1, 1.4, 2);
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

function paletteArrays(THREE) {
  const out = {};
  for (const key of Object.keys(COLORS)) {
    const c = new THREE.Color(COLORS[key]);
    out[key] = [c.r, c.g, c.b];
  }
  return out;
}

export function createBuildings(THREE, config) {
  const C = paletteArrays(THREE);
  const zone = createZone();
  const out = { colliders: [], sitPoints: [], interactables: [], surfaces: [] };
  const places = (config && config.places) || {};
  const builders = {
    cafe: (p, W, D, s) => buildCafe(p, C, W, D, s),
    pizzaStore: (p, W, D, s) => buildPizza(p, C, W, D, s),
    restaurant: (p, W, D, s) => buildRestaurant(p, C, W, D, s),
    hotel: (p, W, D, s) => buildHotel(p, C, W, D, s),
    houseA: (p, W, D) => buildHouse(p, C, W, D, { flip: 1, wall: C.plaster, roof: C.terracotta, name: SIGN.nameA }),
    houseB: (p, W, D) => buildHouse(p, C, W, D, { flip: -1, wall: C.cream, roof: C.indigo, name: SIGN.nameB }),
    school: (p, W, D) => buildSchool(p, C, W, D),
    station: (p, W, D) => buildStation(p, C, W, D),
    busStand: (p, W, D) => buildBusStand(p, C, W, D)
  };
  for (const id of Object.keys(builders)) {
    const place = places[id];
    if (!place) continue;
    const pen = createPen(THREE, zone, id, place, C, out);
    builders[id](pen, place.footprint.width, place.footprint.depth, place.storeys || 1);
  }
  const { materials, textures } = createMaterials(THREE);
  const group = new THREE.Group();
  group.name = 'buildings';
  let drawCalls = 0;
  for (const key of MATERIAL_KEYS) {
    const batch = zone[key];
    if (!batch.idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(batch.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(batch.col, 3));
    geo.setIndex(batch.idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = 'buildings-' + key;
    mesh.castShadow = !!SHADOW_CASTERS[key];
    mesh.receiveShadow = true;
    group.add(mesh);
    drawCalls++;
  }
  return {
    group,
    colliders: out.colliders,
    sitPoints: out.sitPoints,
    interactables: out.interactables,
    surfaces: out.surfaces,
    drawCalls,
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const key of Object.keys(materials)) materials[key].dispose();
      for (const t of textures) t.dispose();
    }
  };
}