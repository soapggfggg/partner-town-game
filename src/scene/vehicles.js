// vehicles.js - train, level crossing and town bus for the Partner town.
// GRAPHIC ENHANCE: procedural livery/destination textures, vertex-colour detail.
// LIGHT ENHANCE: glowing windows/headlights tuned for the quality bloom pass.
// MOTION GRAPHICS: train passes every ~45 s, barriers/lights react, bus loops
// the town stopping at the cafe and bus stand with sliding doors.
// Plain Three.js, THREE passed in, no external assets, <=16 draw calls.
const PI = Math.PI;

function canvasTexture(THREE, w, h, draw) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Merged-geometry pen: primitives -> one mesh per material key.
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
      const m = new THREE.Mesh(g, mats[k]); m.name = 'vehicles-' + k;
      m.castShadow = !!shadow; m.receiveShadow = true;
      parent.add(m); draws++;
    }
    return draws;
  }
  return { add, box, cyl, plane, build };
}

export function createVehicles(THREE, config, options = {}) {
  const cfg = config || {};
  const station = (cfg.places && cfg.places.station && cfg.places.station.position) || { x: -30, z: 66 };
  const busStand = (cfg.places && cfg.places.busStand && cfg.places.busStand.position) || { x: -27, z: 48 };
  const trackZ = station.z + 8;            // rails just south of the station
  const crossX = -24;                      // north-south road crossing the track
  const group = new THREE.Group(); group.name = 'vehicles';
  const colliders = [], interactables = [];
  const textures = [];

  // ---------- GRAPHIC ENHANCE: procedural textures ----------
  const gravelTex = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#8b8578'; g.fillRect(0, 0, w, h);
    let s = 42; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 2600; i++) {
      const v = 105 + rnd() * 70;
      g.fillStyle = `rgb(${v | 0},${(v * 0.96) | 0},${(v * 0.86) | 0})`;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 3.4, 1 + rnd() * 2.4, rnd() * 3, 0, 7); g.fill();
    }
  });
  if (gravelTex) { gravelTex.wrapS = gravelTex.wrapT = THREE.RepeatWrapping; textures.push(gravelTex); }
  const destTex = (main, sub, bg, fg) => {
    const t = canvasTexture(THREE, 256, 64, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 30px sans-serif'; g.fillText(main, w / 2, h / 2 - 8);
      g.font = '600 15px sans-serif'; g.fillText(sub, w / 2, h / 2 + 19);
    });
    if (t) textures.push(t);
    return t;
  };
  const trainDest = destTex('さくら行き', 'SAKURA', '#1d2b24', '#ffe9b8');
  const busDest = destTex('まちバス', 'TOWN BUS', '#14313d', '#cdeffd');

  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o));
  const mats = {
    body: std({ roughness: 0.55 }),
    track: std({ map: gravelTex || undefined, roughness: 0.95 }),
    glow: std({ color: 0x201a10, emissive: 0xffc978, emissiveIntensity: 1.15, roughness: 0.4 }),
    crossLight: std({ color: 0x1a0505, emissive: 0xff2a1e, emissiveIntensity: 0.15, roughness: 0.4 }),
    trainDest: std({ map: trainDest || undefined, emissive: 0xffffff, emissiveMap: trainDest || undefined, emissiveIntensity: 0.55, roughness: 0.6 }),
    busDest: std({ map: busDest || undefined, emissive: 0xffffff, emissiveMap: busDest || undefined, emissiveIntensity: 0.55, roughness: 0.6 })
  };

  // ---------- track, crossing furniture (static, merged) ----------
  const pen = makePen(THREE);
  const L = 380; // track length along x
  pen.box('track', L, 0.22, 3.6, 0, 0.11, trackZ, 0x9a9384, { us: 90, vs: 1 });
  for (const dz of [-0.72, 0.72]) pen.box('track', L, 0.14, 0.09, 0, 0.34, trackZ + dz, 0xb9c0c6, { us: 90 });
  // sleepers, instanced feel via merged repeats every 0.9 m near town, sparser far
  for (let x = -L / 2; x < L / 2; x += (Math.abs(x) < 90 ? 0.9 : 2.4))
    pen.box('track', 0.26, 0.1, 2.3, x, 0.26, trackZ, 0x5d4a38);
  // overhead wire poles + wires
  for (let x = -160; x <= 160; x += 32) {
    pen.cyl('track', 0.09, 0.11, 5.6, x, 2.8, trackZ - 2.6, 0x6e7a72, { n: 7 });
    pen.box('track', 0.08, 0.08, 2.8, x, 5.35, trackZ - 1.3, 0x6e7a72);
    pen.box('track', 0.05, 0.5, 0.05, x, 5.05, trackZ, 0x444c48);
  }
  pen.box('track', L, 0.025, 0.025, 0, 4.82, trackZ, 0x2e3336);
  pen.box('track', L, 0.02, 0.02, 0, 5.35, trackZ - 0.0, 0x2e3336);
  // platform edge stones by the station
  pen.box('track', 34, 0.5, 2.4, station.x, 0.25, trackZ - 2.5, 0xb8b0a0, { us: 16 });
  pen.box('track', 34, 0.06, 0.35, station.x, 0.53, trackZ - 1.55, 0xe8d44d);
  // level crossing: road slab, posts, signal boxes, crossbuck signs
  pen.box('track', 7, 0.1, 6.4, crossX, 0.3, trackZ, 0x7d8288, { us: 3, vs: 3 });
  const crossPosts = [[crossX - 3.4, trackZ - 3.1], [crossX + 3.4, trackZ + 3.1]];
  for (const [px, pz] of crossPosts) {
    pen.cyl('track', 0.07, 0.09, 3.1, px, 1.55, pz, 0xd8d4c8, { n: 8 });
    pen.box('track', 0.5, 0.62, 0.18, px, 2.55, pz, 0x2e3336);
    pen.box('track', 0.9, 0.16, 0.05, px, 3.25, pz, 0xf2f0e6, { rz: 0.6 });
    pen.box('track', 0.9, 0.16, 0.05, px, 3.25, pz, 0xf2f0e6, { rz: -0.6 });
    colliders.push({ minX: px - 0.15, maxX: px + 0.15, minZ: pz - 0.15, maxZ: pz + 0.15, minY: 0, maxY: 3.2, kind: 'crossing-post' });
  }
  let drawCalls = pen.build(mats, group, false);

  // crossing lamps (one emissive mesh, flashed in update) + barriers
  const lampPen = makePen(THREE);
  for (const [px, pz] of crossPosts) for (const s of [-0.16, 0.16])
    lampPen.cyl('crossLight', 0.09, 0.09, 0.06, px + s, 2.62, pz + (pz < trackZ ? 0.12 : -0.12), 0xffffff, { rx: PI / 2, n: 10 });
  drawCalls += lampPen.build(mats, group, false);

  const barriers = [];
  for (const [px, pz, dir] of [[crossX - 3.4, trackZ - 3.1, 1], [crossX + 3.4, trackZ + 3.1, -1]]) {
    const pivot = new THREE.Group(); pivot.position.set(px, 1.05, pz); group.add(pivot);
    const bp = makePen(THREE);
    for (let i = 0; i < 6; i++)
      bp.box('body', 0.09, 0.22, 0.92, 0, 0, dir * (0.55 + i * 0.92), i % 2 ? 0xf2f0e6 : 0xd23b2e);
    bp.box('body', 0.34, 0.5, 0.34, 0, -0.1, -dir * 0.25, 0x3a4148);
    drawCalls += bp.build(mats, pivot, true);
    barriers.push({ pivot, dir });
  }

  // ---------- train: 2 cars, cream/green local livery ----------
  const train = new THREE.Group(); train.name = 'train'; group.add(train);
  {
    const tp = makePen(THREE), CREAM = 0xf3ead2, GREEN = 0x2e7d5b, ROOF = 0x8d9299, DARK = 0x2e3336;
    for (let car = 0; car < 2; car++) {
      const cx = car * 20.6 - 10.3; // car centres, train forward = +x
      tp.box('body', 19.6, 2.5, 2.9, cx, 1.95, 0, CREAM);                 // body shell
      tp.box('body', 19.6, 0.55, 2.94, cx, 1.12, 0, GREEN);              // green skirt stripe
      tp.box('body', 19.7, 0.34, 2.7, cx, 3.36, 0, ROOF);                // roof
      tp.box('body', 19.6, 0.5, 2.5, cx, 0.55, 0, DARK);                 // underframe
      for (const s of [-1, 1]) {                                          // side stripe + doors
        tp.box('body', 19.62, 0.34, 0.04, cx, 1.62, s * 1.46, GREEN);
        for (const dx of [-7.6, -2.6, 2.6, 7.6])
          tp.box('body', 1.25, 1.95, 0.05, cx + dx, 1.95, s * 1.46, 0xe4dbc2);
      }
      // glowing window band both sides + cab windows
      for (const s of [-1, 1]) tp.box('glow', 17.8, 0.78, 0.05, cx, 2.48, s * 1.46, 0xffffff);
      for (const dx of [-8.4, -5.1, -1.3, 1.3, 5.1, 8.4]) for (const s of [-1, 1])
        tp.box('body', 0.14, 0.82, 0.06, cx + dx, 2.48, s * 1.46, CREAM); // window pillars
      // bogies + wheels (merged, barely visible at speed)
      for (const bx of [-7.4, 7.4]) {
        tp.box('body', 3.1, 0.55, 2.2, cx + bx, 0.42, 0, DARK);
        for (const wx of [-1.05, 1.05]) for (const wz of [-0.72, 0.72])
          tp.cyl('body', 0.42, 0.42, 0.12, cx + bx + wx, 0.42, wz, 0x1c1f22, { rx: PI / 2, n: 12 });
      }
      // pantograph on the rear car, roof boxes on both
      tp.box('body', 3.4, 0.22, 1.7, cx - 4, 3.62, 0, 0x6e7a72);
      if (car === 0) {
        for (const s of [-1, 1]) {
          tp.box('body', 2.6, 0.07, 0.07, cx + 3.4, 4.25, s * 0.55, DARK, { rz: 0.5 });
          tp.box('body', 2.6, 0.07, 0.07, cx + 3.4, 4.25, s * 0.55, DARK, { rz: -0.5 });
        }
        tp.box('body', 0.9, 0.07, 1.5, cx + 3.4, 4.78, 0, DARK);
      }
    }
    // cab ends: green face, windshield glow, headlights, destination board
    for (const e of [-1, 1]) {
      const ex = e * 20.85;
      tp.box('body', 0.24, 2.5, 2.9, ex, 1.95, 0, GREEN);
      tp.box('glow', 0.1, 0.85, 2.2, ex + e * 0.1, 2.5, 0, 0xffffff);
      for (const s of [-1, 1]) tp.cyl('glow', 0.14, 0.14, 0.1, ex + e * 0.12, 1.35, s * 0.95, 0xffffff, { rz: PI / 2, n: 10 });
      tp.plane('trainDest', 1.7, 0.42, ex + e * 0.14, 3.12, 0, 0xffffff, { ry: e > 0 ? PI / 2 : -PI / 2 });
    }
    drawCalls += tp.build(mats, train, true);
  }
  train.position.set(-260, 0.32, trackZ);
  const trainCollider = { minX: 0, maxX: 0, minZ: trackZ - 1.6, maxZ: trackZ + 1.6, minY: 0, maxY: 3.6, kind: 'train' };
  colliders.push(trainCollider);
  interactables.push({ id: 'station-train', type: 'watch', label: 'Watch the train', labelJa: '電車を見る',
    x: station.x, y: 0.6, z: trackZ - 2.5, radius: 4 });

  // ---------- town bus ----------
  const bus = new THREE.Group(); bus.name = 'town-bus'; group.add(bus);
  const busWheels = [];
  let busDoor;
  {
    const bp = makePen(THREE), CREAM = 0xf6efdd, TEAL = 0x2f7f8f, DARK = 0x2e3336;
    bp.box('body', 2.45, 1.9, 8.6, 0, 1.62, 0, CREAM);                    // shell, forward = +z
    bp.box('body', 2.49, 0.62, 8.64, 0, 0.92, 0, TEAL);                   // skirt band
    bp.box('body', 2.3, 0.3, 8.3, 0, 2.68, 0, 0xe9e2cc);                  // roof cap
    bp.box('body', 1.7, 0.22, 3.4, 0, 2.92, -0.6, 0xb9c0c6);              // roof AC pod
    for (const s of [-1, 1]) {
      bp.box('glow', 0.05, 0.85, 7.4, s * 1.24, 2.05, -0.2, 0xffffff);    // window band
      for (const dz of [-3.4, -1.7, 0, 1.7, 3.4])
        bp.box('body', 0.06, 0.9, 0.14, s * 1.24, 2.05, dz - 0.2, CREAM);
      bp.box('body', 0.06, 0.3, 8.62, s * 1.24, 1.42, 0, TEAL);
    }
    bp.box('glow', 2.05, 0.95, 0.06, 0, 2.08, 4.32, 0xffffff);            // windshield
    bp.box('glow', 1.9, 0.8, 0.06, 0, 2.05, -4.32, 0xffffff);             // rear window
    for (const s of [-1, 1]) {
      bp.cyl('glow', 0.15, 0.15, 0.08, s * 0.82, 1.05, 4.34, 0xffffff, { rx: PI / 2, n: 10 }); // headlights
      bp.box('glow', 0.3, 0.16, 0.06, s * 0.85, 1.1, -4.34, 0xffffff);   // tail lights
      bp.box('body', 0.08, 0.5, 0.3, s * 1.38, 2.2, 4.15, DARK);          // mirrors
    }
    bp.plane('busDest', 1.8, 0.45, 0, 2.78, 4.36, 0xffffff);
    bp.box('body', 2.3, 0.42, 0.24, 0, 0.52, 4.32, 0x4a5058);             // bumpers
    bp.box('body', 2.3, 0.42, 0.24, 0, 0.52, -4.32, 0x4a5058);
    drawCalls += bp.build(mats, bus, true);
    // sliding door (right side, front) - one panel mesh
    const dp = makePen(THREE);
    dp.box('body', 0.07, 1.95, 1.05, 0, 0, 0, TEAL);
    dp.box('glow', 0.08, 0.8, 0.8, 0, 0.42, 0, 0xffffff);
    busDoor = new THREE.Group(); busDoor.position.set(1.26, 1.55, 3.1); bus.add(busDoor);
    drawCalls += dp.build(mats, busDoor, false);
    // wheels: front/rear axle pairs rotate together
    for (const wz of [2.85, -2.85]) {
      const wp = makePen(THREE);
      for (const s of [-1, 1]) {
        wp.cyl('body', 0.46, 0.46, 0.3, s * 1.08, 0, 0, 0x1c1f22, { rz: PI / 2, n: 14 });
        wp.cyl('body', 0.2, 0.2, 0.32, s * 1.08, 0, 0, 0xc9ced4, { rz: PI / 2, n: 10 });
      }
      const axle = new THREE.Group(); axle.position.set(0, 0.46, wz); bus.add(axle);
      drawCalls += wp.build(mats, axle, false);
      busWheels.push(axle);
    }
  }
  const busCollider = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: 0, maxY: 3, kind: 'bus' };
  colliders.push(busCollider);
  interactables.push({ id: 'bus-ride', type: 'ride', label: 'Ride the town bus', labelJa: 'バスに乗る',
    x: busStand.x, y: 0, z: busStand.z, radius: 3.5 });

  // bus route: cafe -> station loop -> bus stand -> bridge -> school loop -> back.
  // Hairpins are wide turning loops (not point reversals) so the bus never
  // snaps around; retraced streets are split into keep-left lanes downstream.
  const routePts = [
    [-24, -20], [-24, 2], [-24, 26], [-24, 40], [-23.2, 49], [-20, 54.5], [-16, 54],
    [-14.2, 50], [-15, 45.5], [-18, 43.8], [-21.5, 44], [-24, 42.5], [-24, 38], [-24, 20], [-23, 4],
    [-15, 1.5], [0, 1.5], [15, 1.5], [21.5, 0.5], [24, -7], [24, -18], [22, -25],
    [18, -27], [15.5, -23], [17, -15.5], [20, -8.5], [22, -4], [15, -1.5], [0, -1.5],
    [-15, -1.5], [-21.5, -4], [-24, -12]
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const route = new THREE.CatmullRomCurve3(routePts, true, 'catmullrom', 0.32);
  route.arcLengthDivisions = 900; // accurate arc length = even bus speed
  const routeLen = route.getLength();
  // stop positions as arc-length metres (nearest sample to cafe / bus stand)
  function nearestS(x, z, dirZ) { // dirZ: +1 southbound pass, -1 northbound pass
    let best = 0, bd = 1e9; const v = new THREE.Vector3(), tv = new THREE.Vector3();
    for (let i = 0; i <= 800; i++) {
      route.getPointAt(i / 800, v); route.getTangentAt(i / 800, tv);
      if (dirZ && tv.z * dirZ < 0.35) continue;
      const d = (v.x - x) * (v.x - x) + (v.z - z) * (v.z - z);
      if (d < bd) { bd = d; best = i / 800; }
    }
    return best * routeLen;
  }
  const stops = [nearestS(-24, -20, 1), nearestS(-24, 40, -1)].sort((a, b) => a - b);

  // ---------- MOTION GRAPHICS: update, zero allocation ----------
  const pos = new THREE.Vector3(), tan = new THREE.Vector3(), tan2 = new THREE.Vector3();
  let trainX = -260, trainTimer = 6, barrierA = 0;
  let busS = stops[0], busSpeed = 0, dwell = 4, doorOpen = 1, roll = 0, busYaw = 0, yawInit = false, nextStop = 1 % stops.length;
  const state = { busSpeed: 0, busDwell: true, trainX: -260, crossing: false };
  const TRAIN_PERIOD = options.trainPeriod || 45;

  function update(time, delta) {
    const dt = Math.min(delta || 0, 0.1);
    // train cycle
    trainTimer -= dt;
    if (trainTimer <= 0 && trainX < -200) trainX = -185;
    if (trainX > -200) {
      const nearStation = Math.min(1, Math.abs(trainX - station.x) / 65);
      const v = 7 + 17 * nearStation;                 // ease: slow past station
      trainX += v * dt;
      train.position.x = trainX;
      train.position.y = 0.32 + Math.sin(time * 9) * 0.012;
      train.rotation.z = Math.sin(time * 5.3) * 0.004; // body sway
      if (trainX > 195) { trainX = -260; train.position.x = -260; trainTimer = TRAIN_PERIOD; }
    }
    trainCollider.minX = train.position.x - 21.5; trainCollider.maxX = train.position.x + 21.5;
    // crossing reacts to approaching train
    const danger = trainX > -200 && Math.abs(trainX - crossX) < 85;
    barrierA += ((danger ? 1 : 0) - barrierA) * Math.min(1, dt * 1.6);
    for (const b of barriers) b.pivot.rotation.x = b.dir * (1 - barrierA) * -1.35;
    mats.crossLight.emissiveIntensity = danger ? (Math.sin(time * 7) > 0 ? 2.4 : 0.12) : 0.15;
    // bus loop with stops: arc-length motion, accel/brake limits, curvature
    // speed cap so hairpins and the bridge turn are taken slowly and smoothly
    const CRUISE = 6.4, ACCEL = 1.5, BRAKE = 2.1;
    let distStop = stops[nextStop] - busS; if (distStop < 0) distStop += routeLen;
    if (dwell > 0) {
      dwell -= dt; busSpeed = 0;
      doorOpen = dwell > 0.7 ? Math.min(1, doorOpen + dt * 1.7) : Math.max(0, doorOpen - dt * 2.4);
      if (dwell <= 0) { busS += 0.05; nextStop = (nextStop + 1) % stops.length; } // roll off, aim at next stop
    } else {
      doorOpen = Math.max(0, doorOpen - dt * 2.4);
      // curvature ahead: tangent swing over the next metres caps the speed
      route.getTangentAt(((busS + 5) % routeLen) / routeLen, tan);
      route.getTangentAt(((busS + 15) % routeLen) / routeLen, tan2);
      let swing = Math.abs(Math.atan2(tan2.x, tan2.z) - Math.atan2(tan.x, tan.z));
      if (swing > PI) swing = PI * 2 - swing;
      const vCurve = swing < 0.05 ? CRUISE : Math.max(1.7, Math.min(CRUISE, Math.sqrt(11 / swing))); // lateral-accel cap
      const vStop = Math.sqrt(2 * 1.7 * Math.max(0, distStop - 0.25));
      const target = Math.min(CRUISE, vCurve, distStop < 26 ? Math.max(vStop, 0) : CRUISE);
      busSpeed += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - busSpeed));
      if (distStop < 0.35 && busSpeed < 0.7) { dwell = 4.2; busSpeed = 0; } // stop where we are, no snap
      else busS += busSpeed * dt;
      if (busS >= routeLen) busS -= routeLen;
    }
    const busU = ((busS % routeLen) + routeLen) % routeLen / routeLen;
    route.getPointAt(busU, pos); route.getTangentAt(busU, tan);
    route.getTangentAt((busU + 0.0035) % 1, tan2);
    bus.position.set(pos.x, 0.02 + Math.sin(time * 11) * 0.005 * Math.min(1, busSpeed), pos.z);
    const yaw = Math.atan2(tan.x, tan.z);
    if (!yawInit) { busYaw = yaw; yawInit = true; }
    let dy = yaw - busYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    busYaw += Math.max(-1.8 * dt, Math.min(1.8 * dt, dy * Math.min(1, dt * 5.5))); // smooth heading, rate-capped
    bus.rotation.y = busYaw;
    let dyaw = Math.atan2(tan2.x, tan2.z) - yaw;
    if (dyaw > PI) dyaw -= PI * 2; if (dyaw < -PI) dyaw += PI * 2;
    roll += (THREE.MathUtils.clamp(-dyaw * busSpeed * 0.5, -0.04, 0.04) - roll) * Math.min(1, dt * 3);
    bus.rotation.z = roll;
    for (const w of busWheels) w.rotation.x += (busSpeed * dt) / 0.46;
    busDoor.position.z = 3.1 - doorOpen * 0.95;       // slide back to open
    const ext = 4.6;
    busCollider.minX = pos.x - ext; busCollider.maxX = pos.x + ext;
    busCollider.minZ = pos.z - ext; busCollider.maxZ = pos.z + ext;
    state.busSpeed = busSpeed; state.busDwell = dwell > 0;
    state.trainX = train.position.x; state.crossing = danger;
  }
  update(0, 0);

  function dispose() {
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const k in mats) mats[k].dispose();
    for (const t of textures) t.dispose();
  }
  return { group, colliders, interactables, drawCalls, update, dispose, state, routeLen };
}
