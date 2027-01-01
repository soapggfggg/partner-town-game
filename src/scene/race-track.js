// race-track.js - compact loop circuit + cute kei cars for the Partner town.
// GRAPHIC ENHANCE: procedural asphalt/banner textures, kerbs, tyre stacks.
// LIGHT ENHANCE: floodlight heads and car lights emissive for bloom.
// MOTION GRAPHICS: cars steer/spin wheels, brake lights react to setSpeed.
// Plain Three.js, THREE passed in, no external assets.
// Track <=14 draw calls, each car <=6 draw calls.
const PI = Math.PI;

function canvasTexture(THREE, w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makePen(THREE) {
  const bins = {};
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const V = new THREE.Vector3(), S = new THREE.Vector3(), NM = new THREE.Matrix3();
  const col = new THREE.Color();
  function bin(k) { return bins[k] || (bins[k] = { p: [], n: [], u: [], c: [], i: [] }); }
  function add(k, geo, x, y, z, hex, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    E.set(o.rx || 0, o.ry || 0, o.rz || 0); Q.setFromEuler(E);
    V.set(x, y, z); S.set(o.sx || 1, o.sy || 1, o.sz || 1);
    M.compose(V, Q, S); NM.getNormalMatrix(M);
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const b = bin(k), base = b.p.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3();
    col.setHex(hex);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      n.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize();
      b.p.push(v.x, v.y, v.z); b.n.push(n.x, n.y, n.z);
      b.u.push(uv ? uv.getX(i) * (o.us || 1) : 0, uv ? uv.getY(i) * (o.vs || 1) : 0);
      b.c.push(col.r, col.g, col.b); b.i.push(base + i);
    }
    if (g !== geo) g.dispose();
  }
  const box = (k, w, h, d, x, y, z, hex, o) => add(k, new THREE.BoxGeometry(w, h, d), x, y, z, hex, o);
  const cyl = (k, r0, r1, h, x, y, z, hex, o = {}) =>
    add(k, new THREE.CylinderGeometry(r0, r1, h, o.n || 10), x, y, z, hex, o);
  const plane = (k, w, h, x, y, z, hex, o) => add(k, new THREE.PlaneGeometry(w, h), x, y, z, hex, o);
  function build(mats, parent, shadow) {
    let draws = 0;
    for (const k in bins) {
      const b = bins[k]; if (!b.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[k]); m.name = 'race-' + k;
      m.castShadow = !!shadow; m.receiveShadow = true;
      parent.add(m); draws++;
    }
    return draws;
  }
  return { add, box, cyl, plane, build };
}

// ---------------------------------------------------------------- kei car
export function createCar(THREE, colour = 0xd94f4f) {
  const group = new THREE.Group(); group.name = 'kei-car';
  const textures = [];
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
  const mats = {
    body: std({ roughness: 0.38, metalness: 0.12 }),
    glass: std({ color: 0x18242e, roughness: 0.18, metalness: 0.3 }),
    light: std({ color: 0x201a10, emissive: 0xffe2a8, emissiveIntensity: 1.2, roughness: 0.4 }),
    brake: std({ color: 0x1a0505, emissive: 0xff2a1e, emissiveIntensity: 0.35, roughness: 0.4 })
  };
  const pen = makePen(THREE), DARK = 0x2e3336;
  // rounded-ish body from stacked boxes, forward = +z, length 3.4 m (kei)
  pen.box('body', 1.62, 0.62, 3.4, 0, 0.62, 0, colour);
  pen.box('body', 1.66, 0.3, 3.44, 0, 0.36, 0, colour);              // lower skirt
  pen.box('body', 1.5, 0.16, 1.5, 0, 1.02, 0.95, colour, { rx: -0.1 }); // bonnet slope
  pen.box('body', 1.46, 0.62, 1.85, 0, 1.24, -0.28, colour);         // cabin frame
  pen.box('body', 1.52, 0.1, 1.95, 0, 1.6, -0.28, 0xf6efdd);         // cream roof
  pen.box('body', 1.5, 0.34, 0.18, 0, 0.42, 1.74, 0xf6efdd);         // bumpers
  pen.box('body', 1.5, 0.34, 0.18, 0, 0.42, -1.74, 0xf6efdd);
  pen.box('body', 0.9, 0.2, 0.06, 0, 0.78, 1.72, DARK);              // grille
  for (const s of [-1, 1]) {
    pen.box('body', 0.1, 0.22, 0.34, s * 0.88, 1.18, 0.62, colour);  // mirrors
    pen.box('body', 0.04, 0.07, 0.42, s * 0.82, 0.98, -0.15, DARK);  // door handles
    // rear wheels merged into body (front pair steer/spin separately)
    pen.cyl('body', 0.31, 0.31, 0.24, s * 0.74, 0.31, -1.12, 0x1c1f22, { rz: PI / 2, n: 14 });
    pen.cyl('body', 0.15, 0.15, 0.26, s * 0.74, 0.31, -1.12, 0xe8e2d2, { rz: PI / 2, n: 10 });
    pen.cyl('light', 0.13, 0.13, 0.07, s * 0.56, 0.86, 1.73, 0xffffff, { rx: PI / 2, n: 12 }); // headlights
    pen.box('brake', 0.34, 0.14, 0.06, s * 0.52, 0.88, -1.73, 0xffffff);                        // tail lights
  }
  // glasshouse
  pen.box('glass', 1.34, 0.52, 0.06, 0, 1.28, 0.66, 0xffffff, { rx: -0.28 });  // windshield
  pen.box('glass', 1.34, 0.5, 0.06, 0, 1.28, -1.22, 0xffffff, { rx: 0.22 });  // rear glass
  for (const s of [-1, 1]) pen.box('glass', 0.05, 0.48, 1.66, s * 0.74, 1.28, -0.28, 0xffffff);
  let drawCalls = pen.build(mats, group, true);
  // front wheels: steer groups with spinning wheel meshes
  const wheels = [];
  for (const s of [-1, 1]) {
    const steer = new THREE.Group(); steer.position.set(s * 0.74, 0.31, 1.12); group.add(steer);
    const wp = makePen(THREE);
    wp.cyl('body', 0.31, 0.31, 0.24, 0, 0, 0, 0x1c1f22, { rz: PI / 2, n: 14 });
    wp.cyl('body', 0.15, 0.15, 0.26, 0, 0, 0, 0xe8e2d2, { rz: PI / 2, n: 10 });
    wp.box('body', 0.27, 0.07, 0.07, 0, 0, 0, DARK); // spoke so spin reads
    const spin = new THREE.Group(); steer.add(spin);
    drawCalls += wp.build(mats, spin, false);
    wheels.push({ steer, spin });
  }
  let steerA = 0, speed = 0, prevSpeed = 0;
  function setSteer(a) { steerA = THREE.MathUtils.clamp(a || 0, -0.55, 0.55); }
  function setSpeed(v) { speed = v || 0; }
  function update(time, delta) {
    const dt = Math.min(delta || 0, 0.1);
    for (const w of wheels) {
      w.steer.rotation.y += (steerA - w.steer.rotation.y) * Math.min(1, dt * 10);
      w.spin.rotation.x += (speed * dt) / 0.31;
    }
    const braking = speed < prevSpeed - 0.4 || speed < -0.1;
    mats.brake.emissiveIntensity += ((braking ? 2.6 : 0.35) - mats.brake.emissiveIntensity) * Math.min(1, dt * 12);
    group.rotation.z = THREE.MathUtils.clamp(-steerA * speed * 0.006, -0.05, 0.05);
    group.rotation.x = THREE.MathUtils.clamp((prevSpeed - speed) * 0.004, -0.03, 0.03);
    prevSpeed = speed;
  }
  function dispose() {
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in mats) mats[k].dispose();
    for (const t of textures) t.dispose();
  }
  return { group, wheels, drawCalls, setSteer, setSpeed, update, dispose };
}

// ---------------------------------------------------------------- circuit
export function createRaceTrack(THREE, config, options = {}) {
  const centre = options.centre || { x: 0, z: 150 };
  const group = new THREE.Group(); group.name = 'race-track';
  group.position.set(centre.x, 0, centre.z);
  const colliders = [], textures = [];

  // loop shape: kidney-ish closed curve, ~230 m lap
  const shapePts = [
    [0, -46], [30, -42], [48, -26], [52, -4], [42, 16], [24, 26],
    [26, 42], [8, 50], [-16, 46], [-34, 34], [-30, 14], [-44, 0],
    [-48, -20], [-34, -38], [-16, -46]
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(shapePts, true, 'catmullrom', 0.6);
  const lapLen = curve.getLength();
  const ROAD_W = 9;

  const asphaltTex = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#4c5157'; g.fillRect(0, 0, w, h);
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 5200; i++) {
      const v = 58 + rnd() * 46;
      g.fillStyle = `rgb(${v | 0},${(v + 3) | 0},${(v + 8) | 0})`;
      g.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
    }
    g.fillStyle = 'rgba(240,240,230,0.85)';
    g.fillRect(w / 2 - 3, 0, 6, 74); g.fillRect(w / 2 - 3, 128, 6, 74); // centre dashes
  });
  if (asphaltTex) { asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping; textures.push(asphaltTex); }
  const bannerTex = canvasTexture(THREE, 512, 80, (g, w, h) => {
    g.fillStyle = '#c8392f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6e8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 44px sans-serif'; g.fillText('さくらサーキット', w / 2, h / 2 - 12);
    g.font = '700 22px sans-serif'; g.fillText('SAKURA CIRCUIT', w / 2, h / 2 + 26);
  });
  if (bannerTex) textures.push(bannerTex);

  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
  const mats = {
    road: std({ map: asphaltTex || undefined, roughness: 0.94 }),
    flat: std({ roughness: 0.9 }),
    banner: std({ map: bannerTex || undefined, roughness: 0.7, side: THREE.DoubleSide }),
    glow: std({ color: 0x201a10, emissive: 0xfff0c8, emissiveIntensity: 1.5, roughness: 0.4 })
  };

  // ribbon builder along curve (asphalt + kerbs)
  function ribbon(width, y, colourFn, uvScale) {
    const N = 220, p = [], n = [], u = [], c = [], idx = [];
    const pos = new THREE.Vector3(), tan = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      curve.getPointAt(t % 1, pos); curve.getTangentAt(t % 1, tan);
      const nx = -tan.z, nz = tan.x;
      for (const s of [-1, 1]) {
        p.push(pos.x + nx * s * width / 2, y, pos.z + nz * s * width / 2);
        n.push(0, 1, 0);
        u.push(s * 0.5 + 0.5, t * lapLen * uvScale);
        col.setHex(colourFn(t, s)); c.push(col.r, col.g, col.b);
      }
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  let drawCalls = 0;
  const addMesh = (geo, mat, name, shadow) => {
    const m = new THREE.Mesh(geo, mat); m.name = name;
    m.castShadow = !!shadow; m.receiveShadow = true; group.add(m); drawCalls++;
    return m;
  };
  // grass runoff disc + kerb ribbon + asphalt
  const grassGeo = new THREE.CircleGeometry(88, 40); grassGeo.rotateX(-PI / 2);
  { // vertex-colour the grass so the shared flat material reads green
    const cnt = grassGeo.attributes.position.count, carr = new Float32Array(cnt * 3);
    const col = new THREE.Color(0x7fae5f);
    for (let i = 0; i < cnt; i++) { carr[i * 3] = col.r; carr[i * 3 + 1] = col.g; carr[i * 3 + 2] = col.b; }
    grassGeo.setAttribute('color', new THREE.BufferAttribute(carr, 3));
  }
  addMesh(grassGeo, mats.flat, 'race-grass').position.y = -0.04;
  addMesh(ribbon(ROAD_W + 1.6, 0.01, (t) => (Math.floor(t * lapLen / 4) % 2 ? 0xd23b2e : 0xf2f0e6), 0.05), mats.flat, 'race-kerbs');
  addMesh(ribbon(ROAD_W, 0.03, () => 0xffffff, 0.14), mats.road, 'race-asphalt');

  // start/finish at curve u=0: chequer strip + gantry + banner
  const startPos = curve.getPointAt(0), startTan = curve.getTangentAt(0);
  const startYaw = Math.atan2(startTan.x, startTan.z);
  const pen = makePen(THREE);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) {
    const lx = -ROAD_W / 2 + (i + 0.5) * ROAD_W / 10, lz = (j - 0.5) * 0.9;
    const wx = startPos.x + Math.cos(startYaw) * lx + Math.sin(startYaw) * lz;
    const wz = startPos.z - Math.sin(startYaw) * lx + Math.cos(startYaw) * lz;
    pen.box('flat', ROAD_W / 10, 0.04, 0.9, wx, 0.05, wz, (i + j) % 2 ? 0x22262b : 0xf2f0e6, { ry: startYaw });
  }
  // gantry posts + truss (banner is its own textured mesh below)
  for (const s of [-1, 1]) {
    const px = startPos.x + Math.cos(startYaw) * s * (ROAD_W / 2 + 1.2);
    const pz = startPos.z - Math.sin(startYaw) * s * (ROAD_W / 2 + 1.2);
    pen.cyl('flat', 0.16, 0.2, 6.4, px, 3.2, pz, 0x3a4148, { n: 8 });
    colliders.push({ minX: centre.x + px - 0.3, maxX: centre.x + px + 0.3, minZ: centre.z + pz - 0.3, maxZ: centre.z + pz + 0.3, minY: 0, maxY: 6.4, kind: 'gantry' });
  }
  pen.box('flat', ROAD_W + 3.2, 0.32, 0.32, startPos.x, 6.3, startPos.z, 0x3a4148, { ry: startYaw + PI / 2 });
  // grandstand on the inside of the start straight
  const gsX = startPos.x + 2, gsZ = startPos.z + 13;
  for (let r = 0; r < 4; r++)
    pen.box('flat', 20, 0.55, 1.5, gsX, 0.5 + r * 0.72, gsZ + r * 1.45, r % 2 ? 0x8a94a0 : 0x76828e);
  pen.box('flat', 20.6, 0.18, 7.4, gsX, 5.1, gsZ + 2.4, 0xc8392f, { rx: 0.1 });
  for (const s of [-9.4, -3.2, 3.2, 9.4]) pen.cyl('flat', 0.11, 0.13, 5.1, gsX + s, 2.55, gsZ + 5.4, 0x3a4148, { n: 7 });
  colliders.push({ minX: centre.x + gsX - 10.3, maxX: centre.x + gsX + 10.3, minZ: centre.z + gsZ - 0.8, maxZ: centre.z + gsZ + 6.4, minY: 0, maxY: 5.4, kind: 'grandstand' });
  // floodlight poles (heads glow below)
  const floodPts = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 6 + 0.04, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const px = p.x - tan.z * (ROAD_W / 2 + 4.5), pz = p.z + tan.x * (ROAD_W / 2 + 4.5);
    pen.cyl('flat', 0.12, 0.16, 8.6, px, 4.3, pz, 0x4a5058, { n: 7 });
    pen.box('flat', 1.7, 0.16, 0.16, px, 8.6, pz, 0x4a5058, { ry: Math.atan2(tan.x, tan.z) });
    floodPts.push([px, pz, Math.atan2(tan.x, tan.z)]);
  }
  drawCalls += pen.build(mats, group, true);
  // banner + floodlight heads
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W + 2.6, 1.7), mats.banner);
  banner.name = 'race-banner';
  banner.position.set(startPos.x, 5.3, startPos.z); banner.rotation.y = startYaw;
  group.add(banner); drawCalls++;
  const glowPen = makePen(THREE);
  for (const [px, pz, yaw] of floodPts) for (const s of [-0.55, 0, 0.55])
    glowPen.box('glow', 0.42, 0.3, 0.12, px + Math.cos(yaw) * s, 8.42, pz - Math.sin(yaw) * s, 0xffffff, { ry: yaw });
  drawCalls += glowPen.build(mats, group, false);


  // instanced geometries need a white colour attribute for vertexColors mats
  const whiteCol = (geo) => {
    const cnt = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cnt * 3).fill(1), 3));
    return geo;
  };
  // tyre stacks + cones, instanced
  const dummy = new THREE.Object3D(), icol = new THREE.Color();
  const tyreGeo = whiteCol(new THREE.TorusGeometry(0.34, 0.17, 7, 12)); tyreGeo.rotateX(PI / 2);
  const tyreCount = 84;
  const tyres = new THREE.InstancedMesh(tyreGeo, mats.flat, tyreCount);
  tyres.name = 'race-tyres'; tyres.castShadow = true; tyres.receiveShadow = true;
  let ti = 0;
  for (let i = 0; i < 28 && ti < tyreCount; i++) {
    const t = i / 28 + 0.012, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const side = i % 2 ? 1 : -1;
    const px = p.x - tan.z * side * (ROAD_W / 2 + 1.5), pz = p.z + tan.x * side * (ROAD_W / 2 + 1.5);
    for (let sIdx = 0; sIdx < 3 && ti < tyreCount; sIdx++) {
      dummy.position.set(px, 0.18 + sIdx * 0.34, pz);
      dummy.rotation.set(0, i * 1.7, 0); dummy.scale.setScalar(1);
      dummy.updateMatrix(); tyres.setMatrixAt(ti, dummy.matrix);
      tyres.setColorAt(ti, icol.setHex(sIdx === 1 ? 0xf2f0e6 : (i % 3 ? 0x2b2f34 : 0xd23b2e)));
      ti++;
    }
  }
  tyres.count = ti; group.add(tyres); drawCalls++;
  const coneGeo = whiteCol(new THREE.ConeGeometry(0.24, 0.62, 9));
  const cones = new THREE.InstancedMesh(coneGeo, mats.flat, 36);
  cones.name = 'race-cones'; cones.castShadow = true;
  for (let i = 0; i < 36; i++) {
    const t = i / 36 + 0.02, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const side = i % 2 ? 1 : -1;
    dummy.position.set(p.x - tan.z * side * (ROAD_W / 2 + 0.55), 0.31, p.z + tan.x * side * (ROAD_W / 2 + 0.55));
    dummy.rotation.set(0, i, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    cones.setMatrixAt(i, dummy.matrix);
    cones.setColorAt(i, icol.setHex(0xe8763a));
  }
  group.add(cones); drawCalls++;

  // sakura around the circuit: instanced trunks + blossom clusters
  const treeSpots = [];
  let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 26; i++) {
    const t = rnd(), p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const side = rnd() > 0.5 ? 1 : -1, off = ROAD_W / 2 + 6 + rnd() * 13;
    treeSpots.push([p.x - tan.z * side * off, p.z + tan.x * side * off, 0.85 + rnd() * 0.5]);
  }
  const trunkGeo = whiteCol(new THREE.CylinderGeometry(0.16, 0.3, 3.1, 7));
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.flat, treeSpots.length);
  trunks.name = 'race-sakura-trunks'; trunks.castShadow = true;
  const canopyGeo = whiteCol(new THREE.IcosahedronGeometry(2.15, 1));
  const canopies = new THREE.InstancedMesh(canopyGeo, mats.flat, treeSpots.length * 3);
  canopies.name = 'race-sakura-canopy'; canopies.castShadow = true;
  let ci = 0;
  treeSpots.forEach(([x, z, s], i) => {
    dummy.position.set(x, 1.55 * s, z); dummy.rotation.set(0, i * 2.3, 0.04);
    dummy.scale.setScalar(s); dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    trunks.setColorAt(i, icol.setHex(0x6b4a3f));
    for (let k = 0; k < 3; k++) {
      dummy.position.set(x + (k - 1) * 1.35 * s, (3.6 + (k % 2) * 0.85) * s, z + ((k * 7) % 3 - 1) * 1.05 * s);
      dummy.rotation.set(0, i + k, 0); dummy.scale.setScalar(s * (0.82 + k * 0.16));
      dummy.updateMatrix(); canopies.setMatrixAt(ci, dummy.matrix);
      canopies.setColorAt(ci, icol.setHex(k === 1 ? 0xffe3ec : 0xf9bfd0));
      ci++;
    }
  });
  group.add(trunks, canopies); drawCalls += 2;

  // checkpoints + spawn points (world space)
  const checkpoints = [];
  for (let i = 0; i < 8; i++) {
    const p = curve.getPointAt(i / 8), tan = curve.getTangentAt(i / 8);
    checkpoints.push({ index: i, x: centre.x + p.x, y: 0, z: centre.z + p.z,
      rotationY: Math.atan2(tan.x, tan.z), radius: ROAD_W / 2 + 1 });
  }
  const back = curve.getPointAt(0.985), backTan = curve.getTangentAt(0.985);
  const spawnPoints = [-2.2, 2.2].map((off) => ({
    x: centre.x + back.x - backTan.z * off, y: 0, z: centre.z + back.z + backTan.x * off,
    rotationY: Math.atan2(backTan.x, backTan.z)
  }));
  // two kei cars parked on the grid
  const cars = [createCar(THREE, 0xd94f4f), createCar(THREE, 0x3e7fc1)];
  cars.forEach((car, i) => {
    car.group.position.set(spawnPoints[i].x - centre.x, 0.03, spawnPoints[i].z - centre.z);
    car.group.rotation.y = spawnPoints[i].rotationY;
    group.add(car.group);
  });

  function update(time, delta) { for (const car of cars) car.update(time, delta); }
  function dispose() {
    for (const car of cars) car.dispose();
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in mats) mats[k].dispose();
    for (const t of textures) t.dispose();
  }
  return { group, colliders, spawnPoints, checkpoints, drawCalls, cars, lapLength: lapLen, update, dispose };
}
