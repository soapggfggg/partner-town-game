// town-links.js - joins the finished modules into one playable world without editing them.
// Each play area (town, circuit, cafe, school, house) has its own groups, ground height,
// colliders, seats and interactions; only the current area is drawn, which keeps phones smooth.
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

// Interior rooms are larger than the facades, so they stand on their own far from town.
export const INTERIOR_LAYOUT = { cafe: { x: 600, z: 0, ry: 0 }, school: { x: 700, z: 0, ry: 0 }, house: { x: 800, z: 0, ry: 0 } };
export const CIRCUIT_CENTRE = { x: 0, z: 900 };
const ROOM = { cafe: [4.72, 4.22, 3.1], school: [14.72, 6.72, 6.6], house: [4.22, 3.72, 2.7] }; // half w, half d, height
const TRACK_Z = 74;

const LABEL_JA = {
  sit: '座る', read: 'メニューを読む', order: '注文する', vending: '飲み物を買う', look: '眺める', enter: '入る', mailbox: '郵便受けを見る',
  ride: 'バスに乗る', feed: '鯉を見る', photo: '記念写真を撮る', hanami: 'お花見する', watch: '電車を見る'
};
const box = (minX, maxX, minZ, maxZ, minY = 0, maxY = 3, kind = 'prop') => ({ minX, maxX, minZ, maxZ, minY, maxY, kind });

// --- one shape for the three collider / seat / interaction formats the modules use
function normCollider(c) {
  if (c.minX !== undefined) return c; // live object: trains and buses keep moving it
  const o = box(c.min.x, c.max.x, c.min.z, c.max.z, c.min.y || 0, c.max.y || 3, c.place || 'prop');
  const w = o.maxX - o.minX, d = o.maxZ - o.minZ;
  if (w * d > 12 || (Math.min(w, d) < 0.32 && Math.max(w, d) > 1)) { o.wall = true; o.maxY = w * d > 12 ? 9 : 3; } else if (Math.max(w, d) > 0.6) o.maxY = 1;
  return o;
}
function normSeat(s) {
  const p = s.position || s, ground = s.seatHeight !== undefined;
  return { id: s.id, x: p.x, z: p.z, seatY: p.y + (ground ? s.seatHeight : 0), ry: s.rotationY !== undefined ? s.rotationY : s.rotY || 0, seiza: s.kind === 'tatami' };
}
function normAct(a) {
  const p = a.position || a;
  return { ...a, x: p.x, y: p.y, z: p.z, labelJa: a.labelJa || LABEL_JA[a.type] || '' };
}

export function linkTown(THREE, m) {
  const { scene, config, env, buildings, interiors, vehicles, race } = m;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), M = new THREE.Matrix4();
  const links = new THREE.Group(); links.name = 'town-links';
  const backdrop = new THREE.Group(); backdrop.name = 'backdrop'; scene.add(backdrop);
  const raceLinks = new THREE.Group(), doors = new THREE.Group();
  scene.add(env.group, buildings.group, vehicles.group, links, race.group, raceLinks, interiors.group, doors);

  // quality.js owns light, sky and fog, so the environment's own copies stand down
  env.group.traverse((o) => { if (o.isLight) o.visible = false; });
  const find = (n) => env.group.getObjectByName(n);
  for (const n of ['sky', 'clouds']) if (find(n)) find(n).visible = false;
  const mountains = find('mountains'); if (mountains) backdrop.add(mountains);
  const petals = find('petals'); if (petals) scene.add(petals);

  // ---------- ground: the railway runs through a cutting where the hills rise ----------
  const h0 = env.group.userData.getHeight;
  const cut = (x, z) => { const h = h0(x, z); return h > 0.05 && Math.abs(z - TRACK_Z) < 13 ? h * ss(4, 13, Math.abs(z - TRACK_Z)) : h; };
  const ground = find('ground');
  if (ground) { const a = ground.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (Math.abs(a.getZ(i) - TRACK_Z) < 13) a.setY(i, a.getY(i) * ss(4, 13, Math.abs(a.getZ(i) - TRACK_Z))); ground.geometry.computeVertexNormals(); }
  // capsules the planting must keep clear: railway and bus lanes [x0, z0, x1, z1, radius]
  const clear = [[-190, TRACK_Z, 190, TRACK_Z, 4.4], [24, 2, 24, -29, 3.4], [24, 2, 24, 14, 3.2], [24, 12, 12, 1.5, 3], [-22, 40, -20, 57, 4.5]];
  const inLane = (x, z, r) => clear.some((c) => { const dx = c[2] - c[0], dz = c[3] - c[1], t = clamp(((x - c[0]) * dx + (z - c[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - c[0] - dx * t, z - c[1] - dz * t) < c[4] + r; });
  const gone = [], kept = [], colliders = [];
  const plants = (test) => env.group.traverse((o) => {
    if (!o.isInstancedMesh || !/^(trunks|foliage|grass|flowers|rocks)/.test(o.name)) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, M); M.decompose(p, q, s);
      const y = p.y + (Math.abs(p.z - TRACK_Z) < 13 && p.y > -0.5 ? cut(p.x, p.z) - Math.max(0, h0(p.x, p.z)) : 0);
      const drop = test(o.name, p, s);
      if (drop) s.setScalar(0.0001);
      if (drop || y !== p.y) { p.y = y; o.setMatrixAt(i, M.compose(p, q, s)); o.instanceMatrix.needsUpdate = true; }
    }
  });
  plants((n, a, k) => { if (n !== 'trunks') return false; const d = inLane(a.x, a.z, 0); (d ? gone : kept).push([a.x, a.z]); if (!d) { const r = 0.17 * k.x + 0.05; colliders.push(box(a.x - r, a.x + r, a.z - r, a.z + r, a.y, a.y + 3.5, 'tree')); } return d; });
  const near = (list, a) => { let b = 1e9; for (const t of list) b = Math.min(b, Math.hypot(t[0] - a.x, t[1] - a.z)); return b; };
  plants((n, a, k) => { if (n === 'trunks') return false; if (!/^foliage/.test(n)) return inLane(a.x, a.z, -1.2); const g = near(gone, a); return (g < 5 && g < near(kept, a)) || (a.y < 1.5 && inLane(a.x, a.z, k.x - 1)); });

  // ---------- small structures: one instanced mesh ----------
  const parts = [], part = (x, y, z, w, h, d, c, ry = 0, rx = 0) => parts.push([x, y, z, w, h, d, c, ry, rx]);
  for (const k of [-1, 1]) { part(-6, -0.12, TRACK_Z + k * 1.75, 17.5, 0.62, 0.22, 0x53665c); part(-6, 0.5, TRACK_Z + k * 1.95, 17, 0.07, 0.07, 0x53665c); for (let i = 0; i < 9; i++) part(-14 + i * 2, 0.3, TRACK_Z + k * 1.95, 0.07, 0.5, 0.07, 0x53665c); }
  for (const x of [-9, -3]) part(x, -1.15, TRACK_Z, 1.1, 2.1, 3.9, 0x9a978d);
  part(-15.2, 1.05, 52.3, 0.1, 2.1, 0.1, 0x4f3828); part(-15.2, 1.05, 49.7, 0.1, 2.1, 0.1, 0x4f3828); part(-15.2, 1.55, 51, 0.07, 0.95, 2.5, 0xf3ead2); part(-15.2, 2.12, 51, 0.34, 0.08, 2.95, 0x3e4f78);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const inst = (list, parent, name) => {
    const mesh = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ name: 'links-metal', roughness: 0.85 }), list.length), c = new THREE.Color();
    list.forEach((b, i) => { M.compose(p.set(b[0], b[1], b[2]), q.setFromEuler(e.set(b[8], b[7], 0)), s.set(b[3], b[4], b[5])); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.setHex(b[6])); });
    mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.castShadow = true; mesh.computeBoundingSphere(); parent.add(mesh); return mesh;
  };
  inst(parts, links, 'links-metal-parts');
  // east bank lane for the bus, in the street's own asphalt
  const street = find('street');
  if (street) {
    const g = new THREE.PlaneGeometry(5, 46, 1, 1); g.rotateX(-PI / 2); g.translate(24, 0.1, -8.5);
    const a = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < a.count; i++) u.setXY(i, a.getX(i) / 2.4, a.getZ(i) / 2.4);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(a.count * 3).fill(1), 3));
    const r = new THREE.Mesh(g, street.material); r.name = 'east-lane'; r.receiveShadow = true; r.userData.castShadow = false; links.add(r);
  }
  const canvasTex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  {
    const t = canvasTex(512, 192, (g, w, h) => {
      g.fillStyle = '#f7efdb'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8392f'; g.fillRect(0, h - 40, w, 40);
      g.fillStyle = '#23313a'; g.textAlign = 'center'; g.font = '700 54px "Hiragino Maru Gothic ProN","Noto Sans JP",sans-serif'; g.fillText('さくらサーキット', w / 2, 76);
      g.font = '600 30px sans-serif'; g.fillText('Taxi to Sakura Circuit', w / 2, 126); g.fillStyle = '#fff6e8'; g.font = '700 24px sans-serif'; g.fillText('タクシーのりば →', w / 2, h - 12);
    });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); b.position.set(-15.25, 1.55, 51); b.rotation.y = -PI / 2; b.name = 'taxi-sign'; links.add(b);
  }

  // ---------- circuit surroundings: meadow, hills and trees from the town's own materials ----------
  {
    const disc = race.group.getObjectByName('race-grass'), cx = CIRCUIT_CENTRE.x, cz = CIRCUIT_CENTRE.z, tint = new THREE.Color(0x8cbb60);
    const dress = (mesh, k) => { const a = mesh.geometry.attributes, n = a.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = a.position.getX(i), z = a.position.getZ(i), v = k + 0.08 * Math.sin(x * 0.09) * Math.cos(z * 0.07); a.uv.setXY(i, x / 6, z / 6); c[i * 3] = tint.r * v; c[i * 3 + 1] = tint.g * v; c[i * 3 + 2] = tint.b * v; } mesh.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); mesh.material = ground.material; mesh.receiveShadow = true; mesh.userData.castShadow = false; };
    if (disc && ground) {
      dress(disc, 1);
      const g = new THREE.RingGeometry(87, 230, 72, 8); g.rotateX(-PI / 2); const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), r = Math.hypot(x, z); a.setY(i, ss(92, 190, r) * (16 + 6 * Math.sin(Math.atan2(z, x) * 5)) - 0.05); }
      g.computeVertexNormals(); const hill = new THREE.Mesh(g, ground.material); hill.position.set(cx, 0, cz); hill.name = 'circuit-hills'; dress(hill, 0.95); raceLinks.add(hill);
    }
    const tr = find('trunks'), fo = find('foliage0');
    if (tr && fo) {
      const n = 84, T = new THREE.InstancedMesh(tr.geometry, tr.material, n), F = new THREE.InstancedMesh(fo.geometry, fo.material, n * 4), c = new THREE.Color();
      let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * PI + R() * 0.06, r = 90 + R() * 38, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, k = 1.3 + R() * 1.1, y = ss(92, 190, r) * (16 + 6 * Math.sin(a * 5)) - 0.15, pink = R() < 0.3;
        q.setFromEuler(e.set(0, R() * 6.28, 0)); T.setMatrixAt(i, M.compose(p.set(x, y, z), q, s.set(k, k * 2.7, k))); T.setColorAt(i, c.setHex(0x6b4a40));
        for (let j = 0; j < 4; j++) { const b = j * 2.1 + a, o = j ? k * 1.15 : 0, w = k * (j ? 1.3 : 1.65); F.setMatrixAt(i * 4 + j, M.compose(p.set(x + Math.cos(b) * o, y + k * (j ? 2.75 : 3.7), z + Math.sin(b) * o), q, s.set(w, w * 0.82, w))); F.setColorAt(i * 4 + j, c.setHex(pink ? [0xffd9e4, 0xf9bfd0][j % 2] : [0x6fa552, 0x5b9150, 0x84b55c][(i + j) % 3])); }
      }
      T.name = 'trunks-circuit'; F.name = 'foliage-circuit'; raceLinks.add(T, F);
    }
  }

  // ---------- paper sliding doors that close the interior rooms ----------
  {
    const t = canvasTex(256, 320, (g, w, h) => { g.fillStyle = '#f6ead0'; g.fillRect(0, 0, w, h); const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, 'rgba(255,214,150,.35)'); k.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#6b432b'; for (let x = 0; x <= 8; x++) g.fillRect(x * 32 - (x % 4 ? 1.5 : 5), 0, x % 4 ? 3 : 10, h); for (let y = 0; y <= 7; y++) g.fillRect(0, y * 36 - 1.5, w, 3); g.fillRect(0, 252, w, 68); });
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: true, color: 0xd8d0c4 });
    for (const [id, w] of [['cafe', 1.6], ['school', 2.4], ['house', 1.5]]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.16), mat); d.rotation.y = PI; d.position.set(INTERIOR_LAYOUT[id].x, 1.1, ROOM[id][1] + 0.02); doors.add(d); }
  }

  // ---------- lamp light: additive pools on the ground and halos, one draw each ----------
  const lamps = [[10.9, 4.2], [-10.9, 4.2], [10.9, -4.2], [-10.9, -4.2], [-28.3, -18, 3.2], [-28.3, -22, 3.2], [-28.3, 2, 3.2], [-28.3, -2, 3.2], [-27.6, 17.8, 3.2], [-27.6, 22.2, 3.2], [-28.5, -50, 4], [31.2, 12.3, 2.6], [31.2, 31.7, 2.6], [37.6, -26, 4.4], [-28, 61.8, 4], [-32, 61.8, 4], [-25.6, 48, 2.6], [-15.9, 51, 2.6], [30, -35.5, 3]];
  const glowTex = canvasTex(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.35, 'rgba(255,255,255,.42)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb765, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const quad = new THREE.PlaneGeometry(2, 2); quad.rotateX(-PI / 2);
  const pools = new THREE.InstancedMesh(quad, poolMat, lamps.length); pools.name = 'lamp-pools'; pools.userData.noRealism = true; pools.renderOrder = 3;
  lamps.forEach((l, i) => pools.setMatrixAt(i, M.compose(p.set(l[0], l[1] > 60 ? 0.6 : 0.15, l[1]), q.identity(), s.setScalar(l[2] || 3.6)))); pools.computeBoundingSphere(); links.add(pools);
  const haloMat = new THREE.PointsMaterial({ map: glowTex, color: 0xffc27a, size: 1.5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(lamps.slice(0, 4).flatMap((l) => [l[0], 1.27, l[1]]), 3));
  const halos = new THREE.Points(hg, haloMat); halos.name = 'lamp-halos'; links.add(halos);

  // ---------- day and night response of materials the modules leave constant ----------
  const river = find('river'), ru = river ? river.material.uniforms : null, rb = ru ? { d: ru.uDeep.value.clone(), s: ru.uShal.value.clone() } : null;
  const uDay = { value: 1 };
  if (petals) { const pm = petals.material; pm.uniforms.uDay = uDay; pm.fragmentShader = 'uniform float uDay;\n' + pm.fragmentShader.replace('gl_FragColor = vec4(', 'gl_FragColor = vec4(uDay * '); pm.needsUpdate = true; }
  if (river) { river.material.uniforms.uDay = uDay; river.material.fragmentShader = 'uniform float uDay;\n' + river.material.fragmentShader.replace('gl_FragColor = vec4(c,', 'gl_FragColor = vec4(c * mix(.12, 1., uDay),'); river.material.needsUpdate = true; }
  const lampMats = [], addLamp = (root, name, day, night) => root.traverse((o) => { if (o.isMesh && o.name === name && !lampMats.some((l) => l[0] === o.material)) lampMats.push([o.material, day, night]); });
  addLamp(buildings.group, 'buildings-glow', 0.42, 1.25); addLamp(vehicles.group, 'vehicles-glow', 0.3, 1.25); addLamp(race.group, 'race-glow', 0.15, 2); addLamp(race.group, 'race-light', 0.4, 1.7);
  function setLamps(k) {
    for (const l of lampMats) l[0].emissiveIntensity = lerp(l[1], l[2], k);
    if (m.detailOptions) m.detailOptions.glowIntensity = lerp(0.45, 1.3, k);
    poolMat.opacity = k * 0.5; haloMat.opacity = k * 0.85; pools.visible = halos.visible = k > 0.03;
  }
  function setLight(sunDir, fog, daylight) {
    uDay.value = lerp(0.16, 1, daylight);
    if (ru) { ru.uSky.value.copy(fog); ru.uSun.value.copy(sunDir); ru.uDeep.value.copy(rb.d); ru.uShal.value.copy(rb.s); }
  }

  // ---------- areas ----------
  const P = config.places, surf = (minX, maxX, minZ, maxZ, y, f) => ({ minX, maxX, minZ, maxZ, y, f });
  const surfaces = (buildings.surfaces || []).map((b) => surf(b.min.x, b.max.x, b.min.z, b.max.z, b.y));
  surfaces.push(
    surf(-190, -15.5, TRACK_Z - 1.8, TRACK_Z + 1.8, 0.24), surf(3.5, 190, TRACK_Z - 1.8, TRACK_Z + 1.8, 0.24), surf(-47, -13, 70.3, 72.7, 0.5), surf(-27.5, -20.5, 70.8, 77.2, 0.35),
    surf(36.4, 39.5, -13.4, -11.8, 0, (x) => 0.12 + 3.48 * clamp((x - 36.6) / 2.8, 0, 1)) // school outside stairs
  );
  colliders.push(...buildings.colliders.map(normCollider), ...vehicles.colliders);
  const br = config.redBridge, vp = config.spots.mountainViewpoint.position;
  for (const k of [-1, 1]) colliders.push(box(-br.length / 2, br.length / 2, k * 1.88 - 0.1, k * 1.88 + 0.1, 0, 2.8, 'rail'), box(28.3 + k * 1.5 + 1.5, 28.7 + k * 1.5 + 1.5, -35.7, -35.3, 0, 3, 'post'));
  colliders.push(box(vp.x - 3.5, vp.x + 3.5, vp.z + 2.34, vp.z + 2.5, vp.y, vp.y + 1.1, 'rail'), box(vp.x - 3.5, vp.x - 3.34, vp.z - 2.5, vp.z + 2.5, vp.y, vp.y + 1.1, 'rail'));
  colliders.push(box(-15.35, -15.05, 49.6, 52.4, 0, 2.2, 'sign'), box(39.35, 39.55, -40.3, -13.5, 3.6, 4.6, 'rail'), box(36.4, 39.3, -13.55, -13.4, 0, 3.6, 'rail'), box(36.4, 39.3, -11.8, -11.65, 0, 3.6, 'rail'));
  for (const l of lamps.slice(0, 4)) colliders.push(box(l[0] - 0.28, l[0] + 0.28, l[1] - 0.28, l[1] + 0.28, 0, 1.8, 'lantern'));
  for (const b of env.sitPoints) { const t = b.position, side = Math.abs(Math.sin(b.rotationY)) > 0.5; colliders.push(box(t.x - (side ? 0.3 : 0.75), t.x + (side ? 0.3 : 0.75), t.z - (side ? 0.75 : 0.3), t.z + (side ? 0.75 : 0.3), t.y, t.y + 0.9, 'bench')); }

  const acts = [...env.interactables, ...buildings.interactables, ...vehicles.interactables].filter((a) => a.type !== 'sit').map(normAct);
  for (const a of acts) {
    if (a.id === 'school-entrance') { a.go = 'school'; a.label = 'Go into the school'; }
    if (a.id === 'houseA-door') { a.go = 'house'; a.label = 'Go inside House A'; }
    if (a.type === 'ride') { a.ride = true; a.label = 'Ride the town bus'; }
  }
  acts.push({ id: 'cafe-room', type: 'enter', go: 'cafe', label: 'Go through to the coffee room', labelJa: '奥の喫茶室へ', x: -36.6, y: 1, z: -17.2, radius: 1.5 },
    { id: 'taxi', type: 'enter', go: 'circuit', label: 'Take a taxi to Sakura Circuit', labelJa: 'サーキットへ行く', x: -16.4, y: 1, z: 51, radius: 2.2 });
  const town = {
    id: 'town', label: 'Town', labelJa: 'さくら町', centre: [0, 0], groups: [env.group, buildings.group, vehicles.group, links], backdrop: true, petals: true,
    height: cut, blocked: (x, z) => h0(x, z) < -0.5 || Math.hypot(x, z) > 126, surfaces, colliders, seats: [...env.sitPoints, ...buildings.sitPoints].map(normSeat), acts,
    ceilings: ['cafe', 'pizzaStore', 'restaurant'].map((k) => box(P[k].position.x - 4.6, P[k].position.x + 3, P[k].position.z - 4.6, P[k].position.z + 4.6, 0, 2.75)),
    spawn: { x: -14, z: -1, ry: PI / 2 },
    exits: { cafe: { x: -35.4, z: -18, ry: PI / 2 }, school: { x: 35.4, z: -26, ry: -PI / 2 }, house: { x: 29.6, z: 12.3, ry: -PI / 2 }, circuit: { x: -17.5, z: 51, ry: -PI / 2 } }
  };
  const room = (id, label, labelJa) => {
    const L = INTERIOR_LAYOUT[id], [hw, hd, H] = ROOM[id], own = (a) => a.building === id;
    const a = interiors.interactables.filter(own).map(normAct);
    a.push({ id: id + '-exit', type: 'exit', go: 'town', label: 'Go back outside', labelJa: '外へ出る', x: L.x, y: 1, z: L.z + hd - 0.5, radius: 1.3 });
    return {
      id, label, labelJa, centre: [L.x, L.z], groups: [interiors.group, doors], indoor: true, height: () => 0.02, blocked: (x, z) => Math.abs(x - L.x) > hw - 0.2 || Math.abs(z - L.z) > hd - 0.2,
      surfaces: [], colliders: interiors.colliders.filter(own), seats: interiors.sitPoints.filter(own).map(normSeat), acts: a,
      room: { minX: L.x - hw + 0.22, maxX: L.x + hw - 0.22, minZ: L.z - hd + 0.22, maxZ: L.z + hd - 0.22, H: id === 'school' ? 3.3 : H }, spawn: { x: L.x, z: L.z + hd - 1.1, ry: PI }
    };
  };
  const cafe = room('cafe', 'Coffee room', '喫茶室'), school = room('school', 'School', 'さくら小学校'), house = room('house', 'House A', 'おうち');
  { // school upstairs slabs and the staircase; house floor is raised behind the genkan step
    const x = INTERIOR_LAYOUT.school.x, hd = 6.72, sz = 2.42, ez = -2.38, F = 3.32;
    school.surfaces.push(surf(x - 14.72, x + 1.05, -hd, hd, F), surf(x + 4, x + 14.72, -hd, hd, F), surf(x + 1.05, x + 4, -hd, ez, F), surf(x + 1.05, x + 4, sz, hd, F), surf(x + 1.05, x + 4, ez, sz, 0, (a, z) => 0.02 + 3.3 * clamp((sz - z) / 4.8, 0, 1)));
    const hx = INTERIOR_LAYOUT.house.x, gz = 3.72 - 1.15; house.height = (a, z) => (Math.abs(a - hx) < 1.1 && z > gz ? 0.03 : 0.1);
  }
  const C = CIRCUIT_CENTRE, sp = race.spawnPoints[0];
  const circuit = {
    id: 'circuit', label: 'Sakura Circuit', labelJa: 'さくらサーキット', centre: [C.x, C.z], groups: [race.group, raceLinks], backdrop: true, petals: true,
    height: () => 0, blocked: (x, z) => Math.hypot(x - C.x, z - C.z) > 88, surfaces: [], colliders: race.colliders, seats: [], spawn: { x: sp.x - 6, z: sp.z + 9, ry: PI },
    acts: [...race.cars.map((c, i) => ({ id: 'car' + i, type: 'drive', car: i, label: i ? 'Drive the blue kei car' : 'Drive the red kei car', labelJa: '軽自動車に乗る', x: 0, y: 0.5, z: 0, radius: 2.6 })),
      { id: 'taxi-home', type: 'exit', go: 'town', label: 'Take a taxi back to town', labelJa: '町へ戻る', x: sp.x - 9, y: 0.5, z: sp.z + 12, radius: 2.4 }]
  };
  // asphalt centre line, read back from the module's own ribbon, for off-road drag
  const line = []; { const r = race.group.getObjectByName('race-asphalt'), a = r.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) line.push([(a.getX(i) + a.getX(i + 1)) / 2 + C.x, (a.getZ(i) + a.getZ(i + 1)) / 2 + C.z]); }
  circuit.offRoad = (x, z) => { let b = 1e9; for (const l of line) { const d = (l[0] - x) * (l[0] - x) + (l[1] - z) * (l[1] - z); if (d < b) b = d; } return b > 30; };
  { // return-taxi post and the exact stand-in collider for it
    inst([[sp.x - 9, 1.1, sp.z + 13.2, 0.1, 2.2, 0.1, 0x4f3828, 0, 0], [sp.x - 9, 2, sp.z + 13.15, 1.5, 0.5, 0.08, 0xf3ead2, 0, 0], [sp.x - 9, 1.72, sp.z + 13.14, 1.5, 0.1, 0.09, 0xc8392f, 0, 0]], raceLinks, 'circuit-metal-post');
    colliders.push(); circuit.colliders = [...race.colliders, box(sp.x - 9.1, sp.x - 8.9, sp.z + 13.1, sp.z + 13.3, 0, 2.2, 'post')];
  }

  const areas = { town, cafe, school, house, circuit };
  const travel = [
    { id: 'bridge', ja: '赤い橋', en: 'Red Bridge', area: 'town', x: -14, z: -1, ry: PI / 2 }, { id: 'cafe', ja: '喫茶店', en: 'Cafe', area: 'town', x: -26.5, z: -20, ry: -PI / 2 },
    { id: 'school', ja: '小学校', en: 'School', area: 'town', x: 32.5, z: -26, ry: PI / 2 }, { id: 'house', ja: 'おうち', en: 'House A', area: 'town', x: 28, z: 14, ry: PI / 2 },
    { id: 'station', ja: 'さくら駅', en: 'Station', area: 'town', x: -30, z: 69, ry: 0 }, { id: 'forest', ja: '森のベンチ', en: 'Forest bench', area: 'town', x: 27.5, z: 62, ry: PI / 2 },
    { id: 'view', ja: '展望台', en: 'Viewpoint', area: 'town', x: 30, z: -99.6, y: 18, ry: 0 }, { id: 'circuit', ja: 'サーキット', en: 'Sakura Circuit', area: 'circuit', ...circuit.spawn }
  ];
  const signs = [['赤い橋', 'Red Bridge', 0, 0, 13], ['喫茶店', 'Cafe', -32, -20, 9], ['ピザ屋', 'Pizza Store', -32, 0, 8], ['食堂', 'Restaurant', -32, 20, 9], ['旅館', 'Hotel', -34, -50, 15], ['おうち', 'House A', 33, 14, 8], ['おとなりさん', 'House B', 33, 30, 8], ['さくら小学校', 'School', 42, -26, 19], ['さくら駅', 'Station', -30, 67, 15], ['バス停', 'Bus Stand', -25, 49, 7], ['森のベンチ', 'Forest bench', 29, 62, 11], ['展望台', 'Viewpoint', 30, -100, 9], ['山道', 'Mountain trail', 35, -62, 28]];
  const placeAt = (x, z) => { let b = null, d = 1; for (const g of signs) { const k = Math.hypot(x - g[2], z - g[3]) / g[4]; if (k < d) { d = k; b = g; } } return b || ['川べりの道', 'Riverside path']; };

  function setArea(id) {
    for (const k in areas) for (const g of areas[k].groups) g.visible = false;
    const a = areas[id]; for (const g of a.groups) g.visible = true;
    backdrop.visible = !!a.backdrop; backdrop.position.set(a.centre[0], 0, a.centre[1]); if (mountains) { mountains.position.set(0, 0, 0); mountains.updateMatrix(); }
    return a;
  }

  // ---------- bus: keep left, climb the bridge, turn smoothly ----------
  const bus = vehicles.group.getObjectByName('town-bus'), busCol = vehicles.colliders.find((c) => c.kind === 'bus');
  let busYaw = bus ? bus.rotation.y : 0;
  function postVehicles(dt) {
    if (!bus) return;
    let d = bus.rotation.y - busYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); busYaw += clamp(d, -5 * dt, 5 * dt); // vehicles.js already smooths heading; this only follows
    let x = bus.position.x, z = bus.position.z;
    if (z > 51) z = 51 + (z - 51) * 0.3;
    x += 2 * ss(-15, -21, x);
    const onBridge = 1 - ss(9.5, 15, Math.abs(x)), lane = 1.15 * (1 - onBridge);
    x += Math.cos(busYaw) * lane; z = (z - Math.sin(busYaw) * lane) * (1 - onBridge);
    const deck = (a) => Math.max(0.02, Math.abs(a) < 9 ? 0.12 + 1.6 * (1 - (a / 9) * (a / 9)) : 0.08), fx = Math.sin(busYaw), a = deck(x + fx * 2.85), b = deck(x - fx * 2.85);
    bus.position.set(x, (a + b) / 2 + 0.02, z); bus.rotation.set(-Math.atan2(a - b, 5.7), busYaw, bus.rotation.z, 'YXZ');
    const sn = Math.abs(Math.sin(busYaw)), cs = Math.abs(Math.cos(busYaw)), hx = sn * 4.35 + cs * 1.28, hz = cs * 4.35 + sn * 1.28;
    busCol.minX = x - hx; busCol.maxX = x + hx; busCol.minZ = z - hz; busCol.maxZ = z + hz; busCol.minY = bus.position.y; busCol.maxY = bus.position.y + 3;
  }
  // keep the shadow flags each author chose; applyRealism would otherwise make the ground cast
  for (const r of [env.group, buildings.group, vehicles.group, race.group, raceLinks]) r.traverse((o) => { if (o.isMesh && typeof o.userData.castShadow !== 'boolean') o.userData.castShadow = o.castShadow; });
  return { areas, travel, placeAt, setArea, setLamps, setLight, postVehicles, petals, bus, race, roots: [env.group, buildings.group, vehicles.group, links, race.group, raceLinks, backdrop] };
}
