// npcs.js - townspeople walking the Partner town: cafe street, red bridge,
// riverbank, school side, plus a seated pair and bridge watchers.
// MOTION GRAPHICS: walk swing, bob, pauses to look at the river.
// Cheap by design: one InstancedMesh per body part for ALL people
// (6 draw calls total), shared geometry/material, no per-frame allocation.
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// walking loops [x, z, pauseSecondsAtPoint]
const LOOPS = [
  [[-28.4, -30, 0], [-28.4, -12, 3], [-28.4, 8, 0], [-28.4, 26, 4], [-27, 34, 0], [-26.6, 10, 0], [-26.6, -16, 0], [-27, -34, 5]], // cafe street
  [[-20, 1.1, 0], [-8, 1.1, 4], [6, 1.1, 0], [18, 1.1, 3], [26.5, -4, 0], [27.5, -18, 4], [26, -6, 0], [14, -1.1, 0], [0, -1.1, 5], [-14, -1.1, 0]], // bridge + school side
  [[-12.5, -42, 4], [-12.5, -18, 0], [-12.5, 6, 3], [-12.5, 30, 0], [-13.5, 44, 5], [-14.5, 18, 0], [-14.5, -12, 0], [-13.5, -34, 0]], // riverbank
  [[27.5, 34, 3], [27.5, 14, 0], [28.5, -2, 0], [28.5, -20, 4], [26.5, -30, 0], [25.5, -12, 0], [25.5, 12, 0], [26, 28, 0]], // east bank / houses
];
const SKIN = [0xf2c9a4, 0xe8b48c, 0xd99e72, 0xf6d3ae];
const TOPS = [0xc8554d, 0x3e6fa3, 0xe8e2d2, 0x5d8a5a, 0xe0a83e, 0x7a5fa0, 0xd97b9c, 0x46606e, 0xf0f0f0, 0x94553a];
const LEGS = [0x3a4356, 0x5a4a3a, 0x2e3a34, 0x6e7a8a, 0x8a5a6e, 0x444444];
const HAIR = [0x2a2018, 0x3d2c1e, 0x191919, 0x5a4632, 0x8a8a8a];

export function createNPCs(THREE, options = {}) {
  const group = new THREE.Group(); group.name = 'npcs';
  // 8 walkers (2 per loop, offset), 2 seated at cafe, 2 standing on bridge
  const people = [];
  for (let l = 0; l < LOOPS.length; l++) for (let k = 0; k < 2; k++)
    people.push({ loop: LOOPS[l], seg: (k * 3 + l) % LOOPS[l].length, t: k * 0.45, pause: 0, speed: 1.05 + ((l * 2 + k) % 4) * 0.14, phase: (l * 2 + k) * 1.7, x: 0, z: 0, y: 0, yaw: 0, sit: 0, h: 0.92 + ((l + k * 3) % 5) * 0.035 });
  people.push({ x: -11, z: 7, y: 0, yaw: PI / 2, sit: 1, phase: 0.4, speed: 0, h: 0.95, still: true });   // river bench (env sit point)
  people.push({ x: -11, z: 8.9, y: 0, yaw: PI / 2, sit: 1, phase: 2.2, speed: 0, h: 1.0, still: true });    // river bench
  people.push({ x: -2.5, z: -1.35, y: 0, yaw: PI, sit: 0, phase: 1.1, speed: 0, h: 0.98, still: true });         // bridge, looking at river
  people.push({ x: -1.4, z: -1.35, y: 0, yaw: PI + 0.2, sit: 0, phase: 3.0, speed: 0, h: 0.93, still: true });
  const N = people.length;

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  const legGeo = new THREE.BoxGeometry(0.115, 0.8, 0.135); legGeo.translate(0, -0.4, 0);
  const armGeo = new THREE.BoxGeometry(0.09, 0.62, 0.1); armGeo.translate(0, -0.29, 0);
  const torsoGeo = new THREE.CylinderGeometry(0.155, 0.205, 0.66, 9); torsoGeo.translate(0, 0.33, 0);
  const headGeo = new THREE.SphereGeometry(0.145, 10, 8);
  const hairGeo = new THREE.SphereGeometry(0.152, 10, 7); hairGeo.scale(1, 0.82, 1);
  const parts = {
    torso: new THREE.InstancedMesh(torsoGeo, mat, N),
    head: new THREE.InstancedMesh(headGeo, mat, N),
    hair: new THREE.InstancedMesh(hairGeo, mat, N),
    legL: new THREE.InstancedMesh(legGeo, mat, N), legR: new THREE.InstancedMesh(legGeo, mat, N),
    armL: new THREE.InstancedMesh(armGeo, mat, N), armR: new THREE.InstancedMesh(armGeo, mat, N),
  };
  const col = new THREE.Color();
  for (const k in parts) { parts[k].castShadow = true; parts[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage); parts[k].frustumCulled = false; group.add(parts[k]); }
  people.forEach((p, i) => {
    parts.torso.setColorAt(i, col.setHex(TOPS[i % TOPS.length]));
    parts.head.setColorAt(i, col.setHex(SKIN[i % SKIN.length]));
    parts.hair.setColorAt(i, col.setHex(HAIR[i % HAIR.length]));
    parts.legL.setColorAt(i, col.setHex(LEGS[i % LEGS.length])); parts.legR.setColorAt(i, col.setHex(LEGS[i % LEGS.length]));
    parts.armL.setColorAt(i, col.setHex(TOPS[i % TOPS.length])); parts.armR.setColorAt(i, col.setHex(TOPS[i % TOPS.length]));
  });
  for (const k in parts) if (parts[k].instanceColor) parts[k].instanceColor.needsUpdate = true;

  const deckY = (x, z) => (Math.abs(z) < 2.4 && Math.abs(x) < 9.5 ? 0.14 + 1.55 * Math.max(0, 1 - (x / 9) * (x / 9)) : 0.06);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  function setPart(mesh, i, x, y, z, rx, ry, rz, s) {
    E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E); V.set(x, y, z); S.set(s, s, s);
    mesh.setMatrixAt(i, M.compose(V, Q, S));
  }
  let time = 0;
  function update(dt, playerPos) {
    time += dt;
    for (let i = 0; i < N; i++) {
      const p = people[i];
      if (!p.still) {
        const far = playerPos && Math.hypot(p.x - playerPos.x, p.z - playerPos.z) > 95;
        if (!far) {
          if (p.pause > 0) p.pause -= dt;
          else {
            const a = p.loop[p.seg], b = p.loop[(p.seg + 1) % p.loop.length];
            const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.max(0.01, Math.hypot(dx, dz));
            p.t += (p.speed * dt) / len; p.phase += dt * p.speed * 3.6;
            if (p.t >= 1) { p.t = 0; p.seg = (p.seg + 1) % p.loop.length; p.pause = b[2] || 0; }
            const a2 = p.loop[p.seg], b2 = p.loop[(p.seg + 1) % p.loop.length];
            p.x = a2[0] + (b2[0] - a2[0]) * p.t; p.z = a2[1] + (b2[1] - a2[1]) * p.t;
            const want = Math.atan2(b2[0] - a2[0], b2[1] - a2[1]);
            p.yaw += wrap(want - p.yaw) * Math.min(1, dt * 4.5);
          }
        }
        p.y = deckY(p.x, p.z);
      } else p.y = deckY(p.x, p.z);
      const walking = !p.still && p.pause <= 0;
      const swing = walking ? Math.sin(p.phase) * 0.52 : 0;
      const bob = walking ? Math.abs(Math.cos(p.phase)) * 0.035 : Math.sin(time * 1.4 + p.phase) * 0.006;
      const s = p.h, hipY = p.y + (p.sit ? 0.5 : 0.82) * s + bob;
      const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
      const off = (lx, lz) => [p.x + lx * cy + lz * sy, p.z - lx * sy + lz * cy];
      let [x, z] = off(0, 0);
      setPart(parts.torso, i, x, hipY, z, p.sit ? 0.06 : 0.03, p.yaw, 0, s);
      setPart(parts.head, i, x + sy * 0.02, hipY + 0.82 * s, z + cy * 0.02, 0, p.yaw + (p.still ? Math.sin(time * 0.3 + p.phase) * 0.35 : 0), 0, s);
      setPart(parts.hair, i, x - sy * 0.018, hipY + 0.865 * s, z - cy * 0.018, -0.12, p.yaw, 0, s);
      const legRx = p.sit ? -1.45 : swing, legRx2 = p.sit ? -1.45 : -swing;
      [x, z] = off(0.095 * s, 0); setPart(parts.legL, i, x, hipY + 0.02, z, legRx, p.yaw, 0, s);
      [x, z] = off(-0.095 * s, 0); setPart(parts.legR, i, x, hipY + 0.02, z, legRx2, p.yaw, 0, s);
      const armRx = p.sit ? -0.55 : -swing * 0.7, armRx2 = p.sit ? -0.5 : swing * 0.7;
      [x, z] = off(0.24 * s, 0); setPart(parts.armL, i, x, hipY + 0.6 * s, z, armRx, p.yaw, 0.1, s);
      [x, z] = off(-0.24 * s, 0); setPart(parts.armR, i, x, hipY + 0.6 * s, z, armRx2, p.yaw, -0.1, s);
    }
    for (const k in parts) parts[k].instanceMatrix.needsUpdate = true;
  }
  update(0, null);
  return { group, update, count: N, drawCalls: 7, dispose() { for (const k in parts) { parts[k].geometry.dispose(); } mat.dispose(); } };
}
