// environment.js - greenery-first Japanese town environment.
// Portable ES module: pass in THREE and the town config, no other imports.
// Axes: +x east, +z south, metres. rotationY: 0 faces +z, PI/2 faces +x. time is in seconds.
export function createEnvironment(THREE, config, options = {}) {
  const cfg = config || {};
  const high = options.quality === 'high';
  const REV = parseInt(THREE.REVISION, 10) || 160;
  const PI = Math.PI;
  const V3 = THREE.Vector3;
  const group = new THREE.Group();
  group.name = 'environment';
  const textures = [], materials = [];
  const uT = { value: 0 };

  // ---------- helpers ----------
  let seed = 20270;
  const R = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + R() * (b - a);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const col = (v) => new THREE.Color(v);
  const colour = (v, d) => {
    if (Array.isArray(v)) v = v[0];
    else if (v && typeof v === 'object' && !v.isColor) v = v.main || v.base || v.rail || v.red || v.water || Object.values(v)[0];
    return col(typeof v === 'string' || typeof v === 'number' || (v && v.isColor) ? v : d);
  };
  const spot = (name, x, z, y = 0) => {
    for (const s of [cfg.spots, cfg.buildings, cfg.locations, cfg]) {
      if (!s) continue;
      let v = Array.isArray(s) ? s.find((o) => o && (o.id === name || o.name === name)) : s[name];
      if (!v) continue;
      v = v.position || v;
      if (Array.isArray(v)) v = { x: v[0], y: v.length > 2 ? v[1] : 0, z: v[v.length - 1] };
      if (Number.isFinite(v.x) && Number.isFinite(v.z)) return { x: v.x, y: v.y || y, z: v.z };
    }
    return { x, y, z };
  };
  const D = new THREE.Object3D();
  const T = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
    D.position.set(x, y, z); D.rotation.set(rx, ry, rz); D.scale.set(sx, sy, sz); D.updateMatrix();
    return D.matrix.clone();
  };
  const ID = new THREE.Matrix4();

  // geometry batch: merges transformed, coloured parts into one buffer
  const batch = () => {
    const P = [], N = [], U = [], K = [], I = [], v = new V3(), nm = new THREE.Matrix3();
    const B = {
      add(g, m, c) {
        const b = P.length / 3, a = g.attributes, p = a.position;
        nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
          v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
          U.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0);
          if (a.color) K.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i));
          else K.push(c.r, c.g, c.b);
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i));
        else for (let i = 0; i < p.count; i++) I.push(b + i);
        g.dispose();
      },
      // f(row, col) returns [x, y, z, u, v, Color]
      grid(nr, nc, f, flip) {
        const p = [], u = [], k = [], ix = [];
        for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
          const o = f(r, c);
          p.push(o[0], o[1], o[2]); u.push(o[3], o[4]); k.push(o[5].r, o[5].g, o[5].b);
          if (r < nr - 1 && c < nc - 1) {
            const a = r * nc + c, b = a + 1, e = a + nc, d = e + 1;
            if (flip) ix.push(a, e, b, b, e, d); else ix.push(a, b, e, b, d, e);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
        g.setIndex(ix); g.computeVertexNormals();
        B.add(g, ID);
      },
      geo() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
        g.setIndex(I); g.computeBoundingSphere();
        return g;
      }
    };
    return B;
  };
  const box = (B, c, x, y, z, sx, sy, sz, ry = 0, rz = 0) => B.add(new THREE.BoxGeometry(sx, sy, sz), T(x, y, z, ry, 1, 1, 1, 0, rz), c);
  const Y = new V3(0, 1, 0);
  const tube = (B, c, a, b, r0, r1, seg = 6, open = true) => {
    const d = new V3().subVectors(b, a), l = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(Y, d.multiplyScalar(1 / l));
    const m = new THREE.Matrix4().compose(new V3().addVectors(a, b).multiplyScalar(0.5), q, new V3(1, 1, 1));
    B.add(new THREE.CylinderGeometry(r1, r0, l, seg, 1, open), m, c);
  };
  const beam = (B, c, a, b, h, w) => {
    const d = new V3().subVectors(b, a), l = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new V3(1, 0, 0), d.multiplyScalar(1 / l));
    B.add(new THREE.BoxGeometry(l + 0.03, h, w), new THREE.Matrix4().compose(new V3().addVectors(a, b).multiplyScalar(0.5), q, new V3(1, 1, 1)), c);
  };

  // ---------- layout ----------
  const pal = cfg.palette || {};
  const riv = cfg.river || {};
  const W = num(riv.width, 12), WL = num(riv.waterLevel, -1.2), HW = W / 2;
  const E = HW + 1.1;       // embankment top edge, distance from river centre
  const PC = E + 2.1;       // river footpath centre
  const SIZE = 170;
  let rp = (riv.path || []).map((p) => (Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : { x: p.x, z: p.z }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z)).sort((a, b) => a.z - b.z);
  rp = rp.filter((p, i) => !i || p.z - rp[i - 1].z > 0.01);
  if (rp.length < 2) rp = [[4, -90], [-3, -45], [0, 0], [4, 45], [-2, 90]].map((p) => ({ x: p[0], z: p[1] }));
  const sl = rp.map((p, i) => (i && i < rp.length - 1 ? (rp[i + 1].x - rp[i - 1].x) / (rp[i + 1].z - rp[i - 1].z) : 0));
  const cx = (z) => {
    const n = rp.length;
    if (z <= rp[0].z) return rp[0].x;
    if (z >= rp[n - 1].z) return rp[n - 1].x;
    let i = 0;
    while (z > rp[i + 1].z) i++;
    const h = rp[i + 1].z - rp[i].z, t = (z - rp[i].z) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * rp[i].x + (t3 - 2 * t2 + t) * h * sl[i] + (3 * t2 - 2 * t3) * rp[i + 1].x + (t3 - t2) * h * sl[i + 1];
  };
  const kz = (z) => Math.hypot(1, cx(z + 0.5) - cx(z - 0.5));
  const rd = (x, z) => Math.abs(x - cx(z)) / kz(z);
  const bankX = (z, off) => cx(z) + off * kz(z);

  const vp = spot('mountainViewpoint', 30, -100, 18);
  const fs = spot('forestSit', 30, 62);
  const cafe = spot('cafe', -34, -20), pizza = spot('pizzaStore', -34, 0), rest = spot('restaurant', -34, 20);
  const hotel = spot('hotel', -36, -50), hA = spot('houseA', 34, 14), hB = spot('houseB', 34, 30);
  const school = spot('school', 44, -26), station = spot('station', -30, 66), bus = spot('busStand', -27, 48);
  const rb = cfg.redBridge || {};
  const bp = rb.position || rb.center || rb;
  const br = { x: num(bp.x, 0), z: num(bp.z, 0), L: num(rb.length, 18), W: num(rb.width, 4), A: num(rb.archHeight, 1.6) };
  const deckY = (x) => { const t = Math.min(1, Math.abs(x - br.x) * 2 / br.L); return 0.1 + br.A * (1 - t * t); };

  // land height: flat town, viewpoint hill, rolling rim
  const land = (x, z) => {
    const k = 1 - ss(4, 55, Math.hypot(x - vp.x, z - vp.z));
    const rim = ss(100, 160, Math.hypot(x, z)) * (9 + 4 * Math.sin(x * 0.05) + 3 * Math.cos(z * 0.06));
    if (!k && !rim) return 0;
    return ss(E + 2, E + 13, rd(x, z)) * (k * (vp.y - 0.35) + (1 - k) * rim);
  };
  const getHeight = (x, z) => {
    if (Math.abs(x - br.x) <= br.L / 2 && Math.abs(z - br.z) <= br.W / 2) return deckY(x);
    if (Math.abs(x - vp.x) <= 3.5 && Math.abs(z - vp.z) <= 2.5) return vp.y;
    return rd(x, z) < E ? WL - 0.9 : land(x, z);
  };

  const keep = [[cafe, 8], [pizza, 8], [rest, 8], [hotel, 12], [hA, 8], [hB, 8], [school, 15], [station, 13], [bus, 5], [vp, 5]]
    .map((b) => [b[0].x, b[0].z, b[1]]);
  const segs = [];
  const free = (x, z, r) => {
    const d = rd(x, z);
    if (d < E + 0.45 + r || (Math.abs(d - PC) < 1.1 + r && Math.abs(z) < 97)) return false;
    for (const b of keep) if (Math.hypot(x - b[0], z - b[1]) < b[2] + r) return false;
    for (const s of segs) {
      const dx = s[2] - s[0], dz = s[3] - s[1];
      const t = Math.min(1, Math.max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz + 1e-6)));
      if (Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) < s[4] + r) return false;
    }
    return true;
  };

  // ---------- procedural textures ----------
  const tex = (w, h, draw, repeat = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = high ? 4 : 2;
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding;
    textures.push(t);
    return t;
  };
  const speck = (base, cols, n, a, b) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, s = rr(a, b), e = s * rr(0.5, 1), q = R() * PI;
      g.fillStyle = pick(cols);
      for (const ox of [0, -w]) for (const oy of [0, -h]) {
        if ((ox && x + s < w) || (oy && y + s < h)) continue;
        g.beginPath(); g.ellipse(x + ox, y + oy, s, e, q, 0, 7); g.fill();
      }
    }
  };
  const grassTex = tex(512, 512, (g, w, h) => {
    speck('#dfe6cf', ['#d3dfc0', '#e9eeda', '#cfdcb9', '#e2e6c8'], 260, 14, 46)(g, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = R() * w, y = R() * h;
      g.strokeStyle = pick(['#c0d2a4', '#eef3de', '#b4c996', '#d8e4c2', '#f5f5df']);
      g.lineWidth = rr(1, 2.2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-4, 4), y - rr(3, 10)); g.stroke();
    }
    for (let i = 0; i < 70; i++) { g.fillStyle = pick(['#ffe3ea', '#ffffff', '#ffd3df']); g.beginPath(); g.ellipse(R() * w, R() * h, 2.4, 1.5, R() * 3, 0, 7); g.fill(); }
  });
  const stoneTex = tex(256, 256, (g, w, h) => {
    speck('#8d8a80', ['#838174', '#96938a'], 300, 2, 6)(g, w, h);
    g.lineJoin = 'round';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = (c + (r % 2) * 0.5) * 32 + rr(4, 6), y = r * 32 + rr(4, 6), sw = rr(19, 23), sh = rr(19, 23), v = Math.floor(rr(188, 238));
      g.fillStyle = g.strokeStyle = 'rgb(' + v + ',' + (v - 3) + ',' + (v - 10) + ')'; g.lineWidth = 6;
      for (const ox of [0, -w]) { g.strokeRect(x + ox, y, sw, sh); g.fillRect(x + ox, y, sw, sh); }
      g.fillStyle = 'rgba(90,90,80,.16)';
      for (let i = 0; i < 9; i++) g.fillRect((x + R() * sw) % w, y + R() * sh, 2, 2);
    }
  });
  const roadTex = tex(128, 128, speck('#77787c', ['#6a6b70', '#85868a', '#7d7e80', '#606267'], 1700, 0.5, 1.4));
  const gravelTex = tex(128, 128, speck('#b5aa98', ['#cfc6b6', '#a3998a', '#ded6c8', '#948b7e', '#c2b5a0'], 900, 1.2, 3.2));
  const leafTex = tex(128, 128, speck('#dedede', ['#ffffff', '#f4f4f4', '#c9c9c9', '#e9e9e9', '#ffffff'], 620, 2, 5));
  const markTex = tex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#f4f2ea';
    g.fillRect(0, 226, w, 30);
    g.font = 'bold 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['止', 'ま', 'れ'].forEach((s, i) => g.fillText(s, 64, 38 + i * 72));
  }, false);
  const cloudTex = tex(256, 128, (g) => {
    for (let i = 0; i < 34; i++) {
      const a = R(), x = 40 + a * 176, r = rr(14, 34) * (0.55 + Math.sin(a * PI) * 0.5), y = 84 - R() * 36 * Math.sin(a * PI);
      const q = g.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, 'rgba(255,252,247,.55)'); q.addColorStop(1, 'rgba(255,240,232,0)');
      g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, false);

  // ---------- shared materials ----------
  const mat = (type, p) => { const m = new THREE[type](p); materials.push(m); return m; };
  const mGround = mat('MeshLambertMaterial', { map: grassTex, vertexColors: true });
  const mStone = mat('MeshStandardMaterial', { map: stoneTex, vertexColors: true, roughness: 0.9 });
  const mRoad = mat('MeshStandardMaterial', { map: roadTex, vertexColors: true, roughness: 0.95 });
  const mGravel = mat('MeshLambertMaterial', { map: gravelTex, vertexColors: true });
  const mMark = mat('MeshLambertMaterial', { map: markTex, transparent: true, depthWrite: false });
  const mSolid = mat('MeshStandardMaterial', { vertexColors: true, roughness: 0.62 });
  const mRock = mat('MeshStandardMaterial', { vertexColors: true, roughness: 0.85 });
  const mTrunk = mat('MeshLambertMaterial', { vertexColors: true });
  const mLeaf = mat('MeshLambertMaterial', { map: leafTex, vertexColors: true });
  const mGrass = mat('MeshLambertMaterial', { vertexColors: true, side: THREE.DoubleSide });
  const windy = (m, amp, fade) => {
    const uA = { value: amp }, uF = { value: fade };
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = uT; s.uniforms.uA = uA; s.uniforms.uF = uF;
      s.vertexShader = `uniform float uT, uA, uF;
` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 ip = instanceMatrix[3].xyz;
  float wv = sin(uT * 1.6 + ip.x * .35 + ip.z * .28) + .5 * sin(uT * 3.1 + ip.x * .9 + ip.z * .4);
  transformed.xz += vec2(1., .45) * wv * uA * max(position.y, 0.);
  transformed *= 1. - smoothstep(uF * .7, uF, distance(ip, cameraPosition));
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  normal = normalize(vNormal);`);
    };
  };
  windy(mLeaf, 0.035, 1e5);
  windy(mGrass, 0.22, high ? 80 : 55);

  const addMesh = (g, m, name, cast, receive) => {
    const o = new THREE.Mesh(g, m);
    o.name = name; o.castShadow = !!cast; o.receiveShadow = !!receive; o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  };
  // instance row: [x, y, z, sx, sy, sz, rotY, Color]
  const inst = (g, m, list, name, cast) => {
    if (!list.length) return null;
    const o = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((e, i) => {
      D.position.set(e[0], e[1], e[2]); D.rotation.set(0, e[6], 0); D.scale.set(e[3], e[4], e[5]); D.updateMatrix();
      o.setMatrixAt(i, D.matrix); o.setColorAt(i, e[7]);
    });
    if (o.computeBoundingSphere) o.computeBoundingSphere(); else o.frustumCulled = false;
    o.name = name; o.castShadow = !!cast; o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  };
  const quads = (g, m, list, name, cast) => {
    const q = [[], [], [], []];
    for (const e of list) q[(e[0] > 0 ? 1 : 0) + (e[2] > 0 ? 2 : 0)].push(e);
    q.forEach((l, i) => inst(g, m, l, name + i, cast));
  };

  // ---------- paths, street, gravel ----------
  const stone = batch(), road = batch(), gravel = batch(), mark = batch(), solid = batch();
  const tmp = col(0);
  const ribbon = (B, pts, width, lift, c, scale, reserve = true) => {
    if (pts.length === 2) pts = [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]];
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], 0, p[1])), false, 'centripetal');
    const s = cv.getSpacedPoints(Math.max(2, Math.ceil(cv.getLength() / 1.8)));
    const tn = s.map((p, i) => new V3().subVectors(s[Math.min(i + 1, s.length - 1)], s[Math.max(i - 1, 0)]).normalize());
    B.grid(s.length, 4, (r, k) => {
      const o = (k / 3 - 0.5) * width, x = s[r].x - tn[r].z * o, z = s[r].z + tn[r].x * o;
      const v = 0.94 + 0.06 * Math.sin(x * 1.3 + z * 0.9);
      return [x, land(x, z) + lift, z, x / scale, z / scale, tmp.copy(c).multiplyScalar(v)];
    });
    if (reserve) for (let i = 0; i < s.length - 1; i += 3) {
      const e = s[Math.min(i + 3, s.length - 1)];
      segs.push([s[i].x, s[i].z, e.x, e.z, width / 2]);
    }
    return { s, tn };
  };
  const cPave = col(0xe6ddcf), cTrail = col(0xcdb18f), white = col(0xffffff);
  const SX = -22; // main street x on the west bank
  for (const side of [-1, 1]) {
    const p = [];
    for (let z = -96; z <= 96; z += 4) p.push([bankX(z, side * PC), z]);
    ribbon(stone, p, 2.2, 0.06, cPave, 3, false);
  }
  const bw = br.x - br.L / 2, be = br.x + br.L / 2, bz = br.z;
  ribbon(road, [[SX, hotel.z - 6], [SX, station.z - 9]], 4.6, 0.09, white, 2.4);
  ribbon(road, [[SX, bz], [bw + 0.1, bz]], 4.2, 0.09, white, 2.4);
  ribbon(road, [[be - 0.1, bz], [25, bz]], 4.2, 0.09, white, 2.4);
  for (const b of [cafe, pizza, rest, hotel]) ribbon(stone, [[SX - 2.2, b.z], [b.x + 4, b.z]], 2.4, 0.06, cPave, 3);
  for (const z of [cafe.z, rest.z, hotel.z, bus.z - 6]) ribbon(stone, [[SX + 2.2, z], [bankX(z, -PC), z]], 1.9, 0.06, cPave, 3);
  ribbon(stone, [[24, bz], [24.5, 8], [25, hA.z], [25, hB.z], [24.5, 44], [fs.x - 4, fs.z - 4], [fs.x - 0.8, fs.z]], 2, 0.06, cPave, 3);
  for (const b of [hA, hB]) ribbon(stone, [[25, b.z], [b.x - 3, b.z]], 1.8, 0.06, cPave, 3);
  ribbon(stone, [[24, bz], [25, -9], [27, -18], [29, school.z], [30, -36]], 2.2, 0.06, cPave, 3);
  const trail = ribbon(stone, [[30, -35], [31, -42], [vp.x + 10, vp.z + 48], [vp.x + 15, vp.z + 38], [vp.x + 8, vp.z + 30], [vp.x + 2.5, vp.z + 23],
    [vp.x + 8, vp.z + 15], [vp.x + 11, vp.z + 6], [vp.x + 7.5, vp.z + 0.4], [vp.x + 3.6, vp.z]], 2, 0.14, cTrail, 3);
  ribbon(gravel, [[station.x - 11, station.z], [SX + 5, station.z]], 17, 0.03, white, 2);
  ribbon(gravel, [[bus.x - 4, bus.z], [SX - 2, bus.z]], 8, 0.03, white, 2);
  ribbon(gravel, [[school.x - 14, school.z + 11], [school.x + 12, school.z + 11]], 12, 0.03, white, 2);

  // Japanese road markings: edge lines, centre dashes, zebra, stop line and tomare text
  const mk = (x, z, w, l, ry = 0, text = false) => {
    const g = new THREE.PlaneGeometry(w, l), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) if (text) u.setY(i, 0.14 + u.getY(i) * 0.86); else u.setXY(i, 0.5, 0.05);
    g.rotateX(-PI / 2); mark.add(g, T(x, 0.12, z, ry), white);
  };
  const z0 = hotel.z - 5, z1 = station.z - 10;
  for (let z = z0; z < z1; z += 5) if (Math.abs(z + 1.2 - bz) > 9) mk(SX, z + 1.2, 0.13, 2.4);
  for (const s of [-1, 1]) {
    mk(SX - 2.05, (s < 0 ? z0 + bz - 5 : bz + 5 + z1) / 2, 0.11, s < 0 ? bz - 5 - z0 : z1 - bz - 5);
    mk(SX + 2.05, (s < 0 ? z0 + bz - 5 : bz + 5 + z1) / 2, 0.11, s < 0 ? bz - 5 - z0 : z1 - bz - 5);
    for (let i = 0; i < 5; i++) mk(SX - 1.7 + i * 0.85, bz + s * 4, 0.45, 2);
    mk(SX - s * 1.02, bz + s * 5.7, 1.9, 0.3);
    mk(SX - s * 1.02, bz + s * 8.3, 1.3, 3.6, s > 0 ? 0 : PI, true);
  }
  for (const s of [-1, 1]) {
    mk((SX + 2.6 + bw) / 2, bz + s * 1.85, bw - SX - 2.6, 0.11);
    mk((be + 25) / 2, bz + s * 1.85, 25 - be, 0.11);
  }

  // ---------- embankments and river bed ----------
  const NZ = 130, rowZ = (r) => -SIZE + (r / NZ) * SIZE * 2;
  const BED = WL - 0.9;
  const cCap = col(0xd9d6cc), cWall = col(0xa9aa9c), cMoss = col(0x77866a), cBed = col(0x9c9078), cDeep = col(0x7c7a68);
  const half = [[E + 0.4, 0, cCap], [E + 0.4, 0.16, cCap], [E, 0.16, cCap], [HW + 0.45, WL + 0.15, cWall], [HW - 0.3, BED - 0.1, cMoss], [HW * 0.45, BED + 0.1, cBed]];
  const sec = half.map((h) => [-h[0], h[1], h[2]]).concat([[0, BED - 0.05, cDeep]], half.slice().reverse());
  const arc = [0];
  for (let i = 1; i < sec.length; i++) arc.push(arc[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1]));
  stone.grid(NZ + 1, sec.length, (r, c) => {
    const z = rowZ(r), s = sec[c];
    return [bankX(z, s[0]), s[1], z, z / 3, arc[c] / 3, tmp.copy(s[2]).multiplyScalar(0.94 + 0.08 * Math.sin(z * 0.8 + c))];
  }, true);

  // ---------- solid batch: bridge, deck, benches, lanterns, torii ----------
  const cRed = colour(pal.bridge, 0xd8412f).lerp(col(0xd63a26), 0.5), cRedD = cRed.clone().multiplyScalar(0.72);
  const cWood = col(0xa9744d), cWoodL = col(0xbd8a60), cInk = col(0x3a2c2a), cGold = col(0xc9a24a), cRock = col(0x9d9a90), cLamp = col(0xffe2a0);
  {
    const n = 46, zr = br.W / 2 - 0.12;
    for (let i = 0; i < n; i++) {
      const x = bw + ((i + 0.5) / n) * br.L, a = Math.atan2(deckY(x + 0.1) - deckY(x - 0.1), 0.2);
      box(solid, i % 3 ? cWood : cWoodL, x, deckY(x) - 0.05, bz, br.L / n * 1.05, 0.1, br.W - 0.3, 0, a);
    }
    const np = 8;
    for (const s of [-1, 1]) {
      const z = bz + s * zr, at = (x, h) => new V3(x, deckY(x) + h, z);
      for (let i = 0; i < 16; i++) {
        const a = bw + (i / 16) * br.L, b = bw + ((i + 1) / 16) * br.L, m = (a + b) / 2;
        beam(solid, cRedD, at(a, -0.2), at(b, -0.2), 0.34, 0.2);
        beam(solid, cRed, at(a, 0.98), at(b, 0.98), 0.11, 0.15);
        beam(solid, cRed, at(a, 0.56), at(b, 0.56), 0.08, 0.08);
        beam(solid, cRed, at(a, 0.16), at(b, 0.16), 0.08, 0.08);
        box(solid, cRed, m, deckY(m) + 0.5, z, 0.06, 0.95, 0.06);
      }
      for (let i = 0; i <= np; i++) {
        const x = bw + 0.1 + (i / np) * (br.L - 0.2), y = deckY(x);
        solid.add(new THREE.CylinderGeometry(0.1, 0.11, 1.35, 8), T(x, y + 0.52, z), cRed);
        solid.add(new THREE.CylinderGeometry(0.125, 0.125, 0.14, 8), T(x, y + 1.22, z), cInk);
        solid.add(new THREE.SphereGeometry(0.12, 8, 6), T(x, y + 1.37, z), cGold);
        solid.add(new THREE.ConeGeometry(0.05, 0.12, 6), T(x, y + 1.51, z), cGold);
      }
      for (const p of [-1, 1]) {
        const x = br.x + p * br.L * 0.18;
        tube(solid, cRedD, new V3(x, BED - 0.2, z - s * 0.25), new V3(x, deckY(x) - 0.3, z - s * 0.25), 0.17, 0.15, 8);
      }
      box(solid, cRock, br.x + s * (br.L / 2 - 0.95), BED / 2 - 0.02, bz, 1.9, -BED, br.W + 1.1);
      box(solid, cCap, br.x + s * (br.L / 2 - 0.95), -0.03, bz, 2.1, 0.12, br.W + 1.3);
    }
    for (const p of [-1, 1]) for (const y of [-0.35, WL + 0.5]) {
      const x = br.x + p * br.L * 0.18;
      box(solid, cRedD, x, y < -0.4 ? y : deckY(x) - 0.45, bz, 0.2, 0.22, br.W - 0.3);
    }
  }
  const sitPoints = [], interactables = [];
  const bench = (x, y, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const b = (k, ox, oy, oz, sx, sy, sz) => box(solid, k, x + ox * c + oz * s, y + oy, z - ox * s + oz * c, sx, sy, sz, ry);
    for (const o of [-0.15, 0.05, 0.25]) b(cWoodL, 0, 0.43, o, 1.5, 0.05, 0.17);
    for (const h of [0.68, 0.88]) b(cWood, 0, h, -0.28, 1.5, 0.13, 0.05);
    for (const o of [-0.6, 0.6]) { b(cInk, o, 0.2, 0.05, 0.08, 0.42, 0.44); b(cInk, o, 0.68, -0.32, 0.07, 0.6, 0.05); }
  };
  const sit = (id, label, x, y, z, ry) => {
    bench(x, y, z, ry);
    keep.push([x, z, 1.3]);
    const position = new V3(x, y, z);
    sitPoints.push({ id, label, position, rotationY: ry, seatHeight: 0.45, facing: new V3(Math.sin(ry), 0, Math.cos(ry)), type: 'bench' });
    interactables.push({ id: id + '-use', type: 'sit', label, position, radius: 1.8, sitPointId: id });
  };
  for (const s of [-1, 1]) {
    sit('forest-' + (s < 0 ? 'a' : 'b'), 'Sit under the trees', fs.x, land(fs.x, fs.z), fs.z + s * 0.9, -PI / 2);
    sit('viewpoint-' + (s < 0 ? 'a' : 'b'), 'Look over the town', vp.x + s * 1, vp.y, vp.z - 1.3, 0);
  }
  keep.push([fs.x - 0.5, fs.z, 3]);
  for (const z of [7, 8.9]) sit('river-west-' + (z < 8 ? 'a' : 'b'), 'Sit by the river', bankX(bz + z, -(E + 3.9)), 0, bz + z, PI / 2);
  for (const z of [-7, -8.9]) sit('river-east-' + (z > -8 ? 'a' : 'b'), 'Sit by the river', bankX(bz + z, E + 3.9), 0, bz + z, -PI / 2);
  interactables.push(
    { id: 'koi', type: 'feed', label: 'Watch the koi', position: new V3(br.x, deckY(br.x), bz + br.W / 2 - 0.6), radius: 2.2 },
    { id: 'viewpoint-photo', type: 'photo', label: 'Take a photo together', position: new V3(vp.x, vp.y, vp.z + 1.5), radius: 2 },
    { id: 'hanami', type: 'hanami', label: 'Enjoy the blossoms', position: new V3(bankX(bz + 16, -PC), 0.06, bz + 16), radius: 2.5 }
  );
  // viewpoint deck
  for (let i = 0; i < 10; i++) box(solid, i % 2 ? cWood : cWoodL, vp.x, vp.y - 0.05, vp.z - 2.25 + i * 0.5, 7, 0.1, 0.48);
  for (const z of [-2.2, 0, 2.2]) box(solid, cInk, vp.x, vp.y - 0.2, vp.z + z, 6.8, 0.2, 0.16);
  for (const x of [-3.3, 0, 3.3]) for (const z of [-2.2, 2.2]) {
    const g = land(vp.x + x, vp.z + z) - 0.5;
    box(solid, cInk, vp.x + x, (vp.y + g) / 2 - 0.1, vp.z + z, 0.18, vp.y - g - 0.1, 0.18);
  }
  box(solid, cWood, vp.x + 3.85, vp.y - 0.2, vp.z, 0.6, 0.16, 2);
  for (let i = 0; i < 6; i++) box(solid, cWood, vp.x - 3.4 + i * 1.36, vp.y + 0.5, vp.z + 2.42, 0.1, 1.05, 0.1);
  for (let i = 0; i < 4; i++) box(solid, cWood, vp.x - 3.42, vp.y + 0.5, vp.z - 2.4 + i * 1.6, 0.1, 1.05, 0.1);
  for (const h of [0.35, 0.68, 1.04]) {
    box(solid, cWoodL, vp.x, vp.y + h, vp.z + 2.42, 7, 0.08, h > 1 ? 0.16 : 0.06);
    box(solid, cWoodL, vp.x - 3.42, vp.y + h, vp.z, h > 1 ? 0.16 : 0.06, 0.08, 4.9);
  }
  // log steps on the trail
  trail.s.forEach((p, i) => {
    if (i < 5 || i > trail.s.length - 2) return;
    box(solid, i % 2 ? cWood : cWoodL, p.x, land(p.x, p.z) + 0.15, p.z, 1.9, 0.14, 0.18, Math.atan2(-trail.tn[i].x, -trail.tn[i].z));
  });
  // small torii at the trail entrance
  for (const s of [-1, 1]) {
    tube(solid, cRed, new V3(30 + s * 1.5, 0, -35.5), new V3(30 + s * 1.38, 3.1, -35.5), 0.15, 0.13, 8);
    box(solid, cInk, 30 + s * 1.5, 0.15, -35.5, 0.4, 0.3, 0.4);
  }
  box(solid, cRed, 30, 2.5, -35.5, 3.5, 0.18, 0.14);
  box(solid, cRed, 30, 3.12, -35.5, 4.1, 0.2, 0.24);
  box(solid, cInk, 30, 3.28, -35.5, 4.5, 0.12, 0.34);
  // stone lanterns on the banks
  for (const q of [[-1, 4.2], [1, 4.2], [-1, -4.2], [1, -4.2], [-1, 30], [1, -30], [-1, -36], [1, 38]]) {
    const z = bz + q[1], x = bankX(z, q[0] * (E + 3.8));
    if (!free(x, z, 0.3)) continue;
    keep.push([x, z, 0.6]);
    box(solid, cRock, x, 0.1, z, 0.6, 0.2, 0.6);
    tube(solid, cRock, new V3(x, 0.2, z), new V3(x, 1, z), 0.14, 0.12, 8);
    box(solid, cRock, x, 1.05, z, 0.5, 0.12, 0.5);
    box(solid, cLamp, x, 1.27, z, 0.32, 0.32, 0.32);
    solid.add(new THREE.ConeGeometry(0.48, 0.3, 4), T(x, 1.58, z, PI / 4), cRock);
    solid.add(new THREE.SphereGeometry(0.08, 6, 4), T(x, 1.77, z), cRock);
  }

  // ---------- trees, bushes ----------
  const trunks = [], leaves = [], trees = [], pinkTrees = [];
  const sak = (Array.isArray(pal.sakura) && pal.sakura.length ? pal.sakura : [0xffd3df, 0xffc2d4, 0xffe4ea, 0xf9b3c9]).map((c) => colour(c, 0xffcfdd).lerp(col(0xffdbe5), 0.3));
  const greens = [0x6fa552, 0x84b55c, 0x5b9150, 0x93bd62, 0x4e8450].map(col);
  const darkG = [0x3f7350, 0x4a7f52, 0x568a56].map(col);
  const barks = [0x6b4a40, 0x7a5748, 0x5d443c].map(col);
  const vary = (c, a = 0.07) => c.clone().multiplyScalar(1 + rr(-a, a));
  const puff = (x, y, z, r, sy, c) => leaves.push([x, y, z, r, r * sy, r * rr(0.9, 1.1), R() * 6.28, c]);
  const apart = (x, z, d) => trees.every((t) => Math.hypot(t[0] - x, t[1] - z) > d);
  const sakura = (x, z, s) => {
    const y = land(x, z), a0 = R() * 6.28, c = pick(sak);
    trees.push([x, z]); pinkTrees.push([x, z, s]);
    trunks.push([x, y - 0.1, z, s * 1.15, s * 3.1, s * 1.15, a0, vary(pick(barks))]);
    puff(x, y + s * 4.1, z, s * 1.75, 0.74, vary(c));
    for (let i = 0; i < 6; i++) {
      const a = a0 + i * 1.047 + rr(-0.2, 0.2), q = s * rr(1.45, 2);
      puff(x + Math.cos(a) * q, y + s * rr(2.95, 3.8), z + Math.sin(a) * q, s * rr(1.1, 1.55), 0.78, vary(R() < 0.7 ? c : pick(sak)));
    }
  };
  const green = (x, z, s, conifer) => {
    const y = land(x, z), a0 = R() * 6.28;
    trees.push([x, z]);
    trunks.push([x, y - 0.2, z, s * 0.85, s * (conifer ? 2.6 : 2.5), s * 0.85, a0, vary(pick(barks))]);
    if (conifer) {
      const c = pick(darkG);
      for (let i = 0; i < 3; i++) puff(x, y + s * (2.1 + i * 1.45), z, s * (1.55 - i * 0.4), 1.05, vary(c).multiplyScalar(0.92 + i * 0.1));
    } else {
      const c = pick(greens);
      puff(x, y + s * 3.6, z, s * 1.55, 0.88, vary(c));
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * 2.09;
        puff(x + Math.cos(a) * s * 1.05, y + s * rr(2.5, 3), z + Math.sin(a) * s * 1.05, s * rr(1.15, 1.45), 0.85, vary(c));
      }
    }
  };
  for (const side of [-1, 1]) for (let z = -88; z <= 90; z += 6.9) {
    const zz = z + rr(-0.8, 0.8), x = bankX(zz, side * (E + 5.6 + rr(-0.3, 0.3)));
    if (Math.abs(zz - bz) > 5 && free(x, zz, 0.5)) sakura(x, zz, rr(0.92, 1.22));
  }
  for (const b of [[cafe, 10], [school, 17.5]]) for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.3, x = b[0].x + Math.cos(a) * b[1], z = b[0].z + Math.sin(a) * b[1];
    if (free(x, z, 0.7) && apart(x, z, 4.5)) sakura(x, z, rr(0.85, 1.1));
  }
  // forest patch, with two trees shading the benches
  for (const s of [-1, 1]) green(fs.x + 2.9, fs.z + s * 2.3, 1.25, false);
  for (let i = 0, n = 0; i < 700 && n < 52; i++) {
    const a = R() * 6.28, r = Math.sqrt(R()) * 20, x = fs.x + Math.cos(a) * r, z = fs.z + Math.sin(a) * r;
    if (free(x, z, 0.9) && apart(x, z, 2.7)) { green(x, z, rr(0.95, 1.5), R() < 0.4); n++; }
  }
  const viewClear = (x, z) => Math.abs(x - vp.x) < 11 && z > vp.z - 4 && z < vp.z + 30;
  for (let i = 0, n = 0; i < 900 && n < 48; i++) {
    const x = rr(-78, 78), z = rr(-92, 90);
    if (!viewClear(x, z) && free(x, z, 2) && apart(x, z, 6)) { green(x, z, rr(0.8, 1.25), Math.abs(x) > 55 && R() < 0.5); n++; }
  }
  for (let i = 0, n = 0; i < 900 && n < 88; i++) {
    const a = R() * 6.28, r = rr(92, 150), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!viewClear(x, z) && free(x, z, 3) && apart(x, z, 7)) { green(x, z, rr(1.8, 2.8), R() < 0.55); n++; }
  }
  const bushC = [0x6fa552, 0x7fb260, 0x5f9a55, 0xe58fae, 0xf3b3c6].map(col);
  for (let i = 0, n = 0; i < 1500 && n < 150; i++) {
    let x, z;
    if (i % 3) { const b = pick(keep); const a = R() * 6.28, r = b[2] + rr(0.6, 4); x = b[0] + Math.cos(a) * r; z = b[1] + Math.sin(a) * r; }
    else { z = rr(-90, 90); x = bankX(z, (R() < 0.5 ? -1 : 1) * (E + rr(3.9, 9))); }
    if (viewClear(x, z) || !free(x, z, 0.7)) continue;
    const r = rr(0.4, 0.85);
    puff(x, land(x, z) + r * 0.4, z, r, 0.75, vary(pick(bushC))); n++;
  }

  // shared lumpy ball: canopies, bushes, rocks
  const ball = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = ball.attributes.position, u = ball.attributes.uv, c = new Float32Array(p.count * 3), v = new V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const q = 1 + 0.1 * Math.sin(v.x * 7 + v.y * 4) * Math.cos(v.z * 6 - v.y * 3), g = 0.72 + 0.3 * (v.y * 0.5 + 0.5);
      c[i * 3] = g * 1.01; c[i * 3 + 1] = g; c[i * 3 + 2] = g;
      p.setXYZ(i, v.x * q, v.y * q, v.z * q);
      u.setXY(i, u.getX(i) * 4, u.getY(i) * 2);
    }
    ball.setAttribute('color', new THREE.BufferAttribute(c, 3));
    ball.computeVertexNormals(); // non-indexed, so this gives flat facets
  }
  quads(ball, mLeaf, leaves, 'foliage', true);
  {
    const B = batch(), o = new V3(0, 0.55, 0);
    tube(B, white, new V3(0, 0, 0), new V3(0.04, 1, 0), 0.2, 0.1, 6);
    tube(B, white, o, new V3(0.95, 1.02, 0.2), 0.08, 0.04, 5);
    tube(B, white, o, new V3(-0.6, 1.04, 0.75), 0.08, 0.04, 5);
    tube(B, white, o, new V3(-0.35, 1, -0.9), 0.08, 0.04, 5);
    inst(B.geo(), mTrunk, trunks, 'trunks', true);
  }

  // ---------- rocks ----------
  const rocks = [], rockC = [0x9a978c, 0x86857c, 0xb0aa9c, 0x7c8274].map(col);
  for (let i = 0; i < 170; i++) {
    const z = i < 60 ? bz + rr(-28, 28) : rr(-120, 120), e = R() < 0.7;
    const off = (R() < 0.5 ? -1 : 1) * (e ? HW - rr(0.1, 1.7) : rr(0, HW - 1.5)), s = e ? rr(0.35, 0.85) : rr(0.2, 0.5);
    rocks.push([bankX(z, off), BED + s * 0.25, z, s * rr(0.9, 1.4), s * (e ? 0.95 : 0.6), s, R() * 6.28, vary(pick(rockC), 0.12)]);
  }
  for (let i = 0; i < 40; i++) {
    const x = rr(-60, 60), z = rr(-90, 88), s = rr(0.2, 0.55);
    if (free(x, z, 0.7)) rocks.push([x, land(x, z) + s * 0.2, z, s * 1.2, s * 0.7, s, R() * 6.28, vary(pick(rockC), 0.1)]);
  }
  inst(ball, mRock, rocks, 'rocks', false);

  // ---------- terrain ----------
  {
    const B = batch(), NC = 45, base = colour(pal.grass, 0x86b85a).lerp(col(0x8fc062), 0.5);
    const light = base.clone().lerp(col(0xc3d77e), 0.4), dark = base.clone().lerp(col(0x4f8a4a), 0.45), pink = col(0xf6c9d4);
    for (const side of [-1, 1]) B.grid(NZ + 1, NC, (r, c) => {
      const z = rowZ(r), t = c / (NC - 1), x = cx(z) + side * ((E + 0.2) * kz(z) + (SIZE + 10 - E) * Math.pow(t, 1.5));
      const n = 0.5 + 0.25 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + 0.25 * Math.sin(z * 0.13 - x * 0.05);
      tmp.copy(dark).lerp(light, n);
      const fd = 1 - ss(10, 23, Math.hypot(x - fs.x, z - fs.z));
      tmp.lerp(dark, Math.max(fd * 0.75, ss(95, 130, Math.hypot(x, z)) * 0.7));
      let k = 0;
      if (Math.abs(x) < 75) for (const p of pinkTrees) k = Math.max(k, 1 - Math.hypot(p[0] - x, p[1] - z) / (4 * p[2]));
      tmp.lerp(pink, Math.min(0.5, k * 0.75));
      return [x, land(x, z), z, x / 6, z / 6, tmp];
    }, side > 0);
    addMesh(B.geo(), mGround, 'ground', false, true);
  }
  addMesh(stone.geo(), mStone, 'stonework', false, true);
  addMesh(gravel.geo(), mGravel, 'gravel', false, true);
  addMesh(road.geo(), mRoad, 'street', false, true);
  addMesh(mark.geo(), mMark, 'markings', false, true).renderOrder = 1;
  addMesh(solid.geo(), mSolid, 'bridge-and-props', true, true);

  // ---------- grass and flowers ----------
  {
    const P = [], N = [], K = [], I = [];
    for (let b = 0; b < 5; b++) {
      const a = b * 1.257, ox = Math.cos(a) * 0.1, oz = Math.sin(a) * 0.1, tx = -Math.sin(a + 0.4), tz = Math.cos(a + 0.4), h = 0.27 + (b % 3) * 0.05, v = b * 6;
      [[0, 0.034, 0, 0.5], [0.6, 0.04, 0.05, 0.85], [1, 0.018, 0.14, 1.12]].forEach((l) => {
        for (const s of [-1, 1]) {
          P.push(ox * (1 + l[2] * 7) + tx * l[1] * s, h * l[0], oz * (1 + l[2] * 7) + tz * l[1] * s);
          N.push(ox, 1, oz); K.push(l[3], l[3], l[3] * 0.92);
        }
      });
      I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4, v + 3, v + 5, v + 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    g.setIndex(I);
    const list = [], gc = [0x8fc25c, 0xa4cf6c, 0x78b052, 0xb6d67a].map(col), count = high ? 7000 : 3400;
    for (let i = 0; i < count * 4 && list.length < count; i++) {
      const q = R(); let x, z;
      if (q < 0.18) { z = rr(-90, 90); x = bankX(z, (R() < 0.5 ? -1 : 1) * (E + rr(0.58, 0.9))); }
      else if (q < 0.5) { z = rr(-80, 85); x = bankX(z, (R() < 0.5 ? -1 : 1) * (E + 3.3 + R() * R() * 8)); }
      else if (q < 0.68) { const a = R() * 6.28, r = Math.sqrt(R()) * 19; x = fs.x + Math.cos(a) * r; z = fs.z + Math.sin(a) * r; }
      else if (q < 0.92) { const s = pick(segs), t = R(), d = (R() < 0.5 ? -1 : 1) * (s[4] + 0.15 + R() * R() * 3), l = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1; x = s[0] + (s[2] - s[0]) * t - (s[3] - s[1]) / l * d; z = s[1] + (s[3] - s[1]) * t + (s[2] - s[0]) / l * d; }
      else { x = rr(-60, 60); z = rr(-80, 85); }
      if (!free(x, z, 0.08)) continue;
      const s = rr(0.9, 1.6);
      list.push([x, land(x, z) - 0.02, z, s * 1.25, s, s * 1.25, R() * 6.28, vary(pick(gc), 0.1)]);
    }
    quads(g, mGrass, list, 'grass', false);

    const F = batch(), stem = col(0x6f9a55);
    [[0, 0.3, 0, 0.2], [0.15, 0.22, 0.08, 1.7], [-0.1, 0.25, 0.13, 3.9], [0.02, 0.18, -0.16, 5]].forEach((f) => {
      const c = new THREE.CircleGeometry(0.065, 6), k = new Float32Array(c.attributes.position.count * 3).fill(1);
      k[0] = 1; k[1] = 0.8; k[2] = 0.35;
      c.setAttribute('color', new THREE.BufferAttribute(k, 3)); c.rotateX(-PI / 2 + 0.45);
      F.add(c, T(f[0], f[1], f[2], f[3]), white);
      const p = new THREE.PlaneGeometry(0.018, f[1]);
      F.add(p, T(f[0], f[1] / 2, f[2], f[3]), stem);
    });
    const fl = [], fc = [0xffe27a, 0xffffff, 0xffb7cf, 0xd9c2f2, 0xff9fb8].map(col);
    for (let i = 0; i < 600 && fl.length < 520; i++) {
      let x = rr(-58, 58), z = rr(-85, 85);
      if (i % 2) x = bankX(z, (R() < 0.5 ? -1 : 1) * (E + rr(3.5, 7)));
      const c = pick(fc);
      for (let j = 0; j < 7; j++) {
        const px = x + rr(-1.1, 1.1), pz = z + rr(-1.1, 1.1), s = rr(0.8, 1.3);
        if (free(px, pz, 0.15)) fl.push([px, land(px, pz), pz, s, s, s, R() * 6.28, vary(c, 0.05)]);
      }
    }
    inst(F.geo(), mGrass, fl, 'flowers', false);
  }

  // ---------- lighting ----------
  const LK = REV >= 155 ? PI : 1; // physical light units from r155
  const sunDir = new V3(-0.62, 0.62, 0.48).normalize();
  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x9aa574, 0.66 * LK);
  const sun = new THREE.DirectionalLight(0xffd9ad, 0.95 * LK);
  sun.castShadow = true;
  const SR = high ? 34 : 28;
  Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 5, far: 150 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  sun.shadow.autoUpdate = high; // smooth mode: re-render only after moving
  sun.shadow.needsUpdate = true;
  group.add(hemi, sun, sun.target);
  const focus = new V3(1e6, 0, 0), want = new V3();
  const moveSun = () => {
    focus.copy(want);
    sun.target.position.copy(focus);
    sun.position.copy(sunDir).multiplyScalar(75).add(focus);
    sun.shadow.needsUpdate = true;
  };
  const sp = spot('spawn', -14, 0);
  want.set(sp.x + 6, 0, sp.z); moveSun();
  const fog = new THREE.Fog(0xead9d4, 60, 340);

  // ---------- custom shaders ----------
  const OUT = `
#include <tonemapping_fragment>
#include <` + (REV >= 154 ? 'colorspace_fragment' : 'encodings_fragment') + `>
`;
  const skyHi = col(0x78aede), skyMid = col(0xc9e0ea), skyLow = col(0xffdfc9);

  // river water
  const wu = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uDeep: { value: colour(pal.river, 0x4f9fa8).lerp(col(0x3f8c94), 0.5) }, uShal: { value: col(0x9fd3c4) }, uSky: { value: skyMid.clone() }, uSun: { value: sunDir.clone() }, uW: { value: W }
  }]);
  wu.uT = uT;
  const mWater = mat('ShaderMaterial', {
    uniforms: wu, transparent: true, depthWrite: false, fog: true,
    vertexShader: `varying vec2 vU; varying vec3 vW; uniform float uT;
#include <fog_pars_vertex>
void main() {
  vU = uv; vec3 p = position;
  p.y += sin(p.z * .9 - uT * 1.8 + p.x) * .018;
  vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `varying vec2 vU; varying vec3 vW;
uniform float uT, uW; uniform vec3 uDeep, uShal, uSky, uSun;
#include <fog_pars_fragment>
float h(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  vec2 f = vec2(vU.x * uW, vU.y);
  float a = n(vec2(f.x * .9, f.y * .35 - uT * .45));
  float b = n(vec2(f.x * 2.6 + a * 1.5, f.y * 1.1 - uT * 1.7));
  float e = min(vU.x, 1. - vU.x) * uW;
  vec3 c = mix(uDeep, uShal, clamp(smoothstep(3.5, 0., e) * .65 + a * .35, 0., 1.));
  vec3 V = normalize(cameraPosition - vW), N = normalize(vec3((a - .5) * .35, 1., (b - .5) * .4));
  float fr = pow(1. - max(dot(N, V), 0.), 3.);
  c = mix(c, uSky, fr * .6);
  float sp = pow(max(dot(N, normalize(V + uSun)), 0.), 120.);
  float gl = smoothstep(.8, .95, n(vec2(f.x * 7., f.y * 5. - uT * 2.4))) * smoothstep(.5, .8, b);
  c += vec3(1., .9, .72) * (sp * .8 + gl * .45);
  float foam = smoothstep(.55, .85, b + smoothstep(1., 0., e) * .4) * smoothstep(1.7, .15, e) * .75;
  foam += smoothstep(.66, .86, b * (.6 + a * .6)) * .3;
  c = mix(c, vec3(.97, .98, .96), clamp(foam, 0., 1.));
  vec2 g = vec2(f.x, f.y - uT * .75) * 1.7, id = floor(g);
  float k = h(id + 7.), pt = step(.9, k) * (1. - smoothstep(.1, .14, length((fract(g) - .5 - (k - .95) * 4.) * vec2(1., 1.5))));
  c = mix(c, vec3(1., .74, .82), pt);
  gl_FragColor = vec4(c, clamp(.5 + fr * .4 + foam * .4 + pt, 0., .96));` + OUT + `#include <fog_fragment>
}`
  });
  {
    const B = batch();
    B.grid(NZ + 1, 5, (r, c) => { const z = rowZ(r); return [bankX(z, (c / 4 - 0.5) * 2 * (HW + 0.42)), WL, z, c / 4, z + SIZE, white]; }, true);
    addMesh(B.geo(), mWater, 'river');
  }

  // koi: white body with orange patches, tinted per fish
  let fish;
  {
    const B = batch(), g = new THREE.SphereGeometry(0.5, 10, 7), p = g.attributes.position, k = [];
    const o = col(0xf0562a), w = col(0xfff4e8);
    for (let i = 0; i < p.count; i++) { const q = Math.sin(p.getZ(i) * 9 + 1) + p.getY(i) * 1.6 > 0.35 ? o : w; k.push(q.r, q.g, q.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
    B.add(g, T(0, 0, 0, 0, 0.3, 0.3, 1), w);
    const t = new THREE.ConeGeometry(0.2, 0.36, 4); t.rotateX(PI / 2);
    B.add(t, T(0, 0.02, -0.58, 0, 0.3, 1, 1), o);
    for (const s of [-1, 1]) { const f = new THREE.ConeGeometry(0.09, 0.24, 4); f.rotateX(PI / 2); B.add(f, T(s * 0.17, -0.04, 0.12, s * -0.7, 1, 0.2, 1), w); }
    fish = inst(B.geo(), mTrunk, [0xffffff, 0xffdf9a, 0xffb49a].map((c, i) => [cx(bz), WL - 0.2, bz + i, 1, 1, 1, 0, col(c)]), 'koi', false);
    fish.frustumCulled = false;
    fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  // falling petals: fully GPU driven, box wraps around the camera so petals recycle
  {
    const n = high ? 1500 : 650, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(0.13, 0.1), a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = R();
    g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    const m = mat('ShaderMaterial', {
      uniforms: { uT }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aP; uniform float uT; varying vec2 vU; varying float vS;
void main() {
  vec3 B = vec3(46., 18., 46.), p = aP.xyz * B, c = cameraPosition + vec3(0., 2., 0.);
  float s = aP.w * 6.283, t = uT * (1. + aP.w * 1.6) + s, y = s * 3. + uT * .5;
  p.y -= uT * (.55 + aP.w * .5);
  p.x += uT * .6 + sin(uT * .9 + s) * .8;
  p.z += uT * .22 + cos(uT * .7 + s * 2.) * .7;
  p = mod(p - c + B * .5, B) - B * .5;
  float k = (1. - smoothstep(17., 23., length(p.xz))) * (.8 + aP.w * .5);
  vec3 q = vec3(position.x, position.y * cos(t), position.y * sin(t)) * k;
  q.xz = vec2(q.x * cos(y) + q.z * sin(y), q.z * cos(y) - q.x * sin(y));
  vU = uv - .5; vS = aP.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + c + q, 1.);
}`,
      fragmentShader: `varying vec2 vU; varying float vS;
void main() {
  float d = length(vU * vec2(1., 1.25)) + smoothstep(.12, 0., abs(vU.y)) * smoothstep(.3, .5, vU.x) * .3;
  if (d > .48) discard;
  gl_FragColor = vec4(mix(vec3(1., .66, .76), vec3(1., .88, .92), clamp(vU.x + .4 + vS * .4, 0., 1.)), 1.);` + OUT + `}`
    });
    const o = addMesh(g, m, 'petals');
    o.frustumCulled = false;
  }

  // layered mountains, colours pre-hazed so they never vanish in fog
  {
    const B = batch(), NA = 96;
    [[148, 58, 36, 0x6f9d62, 0x8db184], [212, 62, 62, 0x88ae94, 0xa3c0ae], [288, 50, 92, 0xa9c2c4, 0xc3d2d6]].forEach((l, j) => {
      const c0 = col(l[3]), c1 = col(l[4]);
      B.grid(6, NA + 1, (r, c) => {
        const a = (c % NA) / NA * PI * 2, t = r / 5, w = Math.sin(a * 5 + j * 2) * 0.16 + Math.sin(a * 11 + j) * 0.1 + Math.sin(a * 23 + j * 5) * 0.05;
        const valley = 0.5 + 0.5 * ss(0.05, 0.4, Math.abs(Math.cos(a))), bump = Math.sin(a * 61 + r * 2.4) * 0.03;
        const y = -5 + l[2] * (0.72 + w * 1.3) * valley * (Math.sin(t * PI / 2) + bump * t), rad = l[0] + t * l[1] + Math.sin(a * 17 + r) * 3;
        return [Math.cos(a) * rad, y, Math.sin(a) * rad, c * 0.75, t * 5, tmp.copy(c0).lerp(c1, 1 - t * 0.8).multiplyScalar(1 + bump * 2)];
      });
    });
    addMesh(B.geo(), mat('MeshLambertMaterial', { map: leafTex, vertexColors: true, fog: false }), 'mountains');
  }

  // gradient sky, pinned to the camera and the far plane
  const sky = addMesh(new THREE.SphereGeometry(1, 20, 12), mat('ShaderMaterial', {
    side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: skyHi }, b: { value: skyMid }, c: { value: skyLow }, s: { value: sunDir } },
    vertexShader: `varying vec3 vD;
void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `uniform vec3 a, b, c, s; varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  vec3 k = mix(mix(c, b, smoothstep(0., .26, d.y)), a, smoothstep(.18, .85, d.y));
  float g = max(dot(d, s), 0.);
  k += vec3(1., .72, .42) * (pow(g, 7.) * .2 + pow(g, 350.) * .9);
  gl_FragColor = vec4(k, 1.);` + OUT + `}`
  }), 'sky');
  sky.frustumCulled = false; sky.renderOrder = 5;
  // remember where the camera looks so the tight shadow box can follow it
  let camSeen = false;
  const camFocus = new V3();
  sky.onBeforeRender = (r, s, camera) => {
    const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1;
    camFocus.set(e[12] - e[8] / l * 12, 0, e[14] - e[10] / l * 12); camSeen = true;
  };

  // clouds: one merged set of town-facing billboards
  const clouds = new THREE.Group();
  {
    const B = batch();
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * 6.283 + rr(-0.15, 0.15), r = rr(270, 320), w = rr(80, 150);
      const g = new THREE.PlaneGeometry(w, w * 0.42);
      B.add(g, T(Math.cos(a) * r, rr(95, 165), Math.sin(a) * r, -a - PI / 2), white);
    }
    const o = addMesh(B.geo(), mat('MeshBasicMaterial', { map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.9, side: THREE.DoubleSide }), 'clouds');
    o.renderOrder = -1;
    clouds.add(o);
    group.add(clouds);
  }

  // ---------- bookkeeping ----------
  let drawCalls = 0; // main pass + worst-case shadow pass
  group.traverse((o) => { if (o.isMesh) drawCalls += o.castShadow ? 2 : 1; });
  Object.assign(group.userData, {
    getHeight, sun, fog,
    refreshShadows() { sun.shadow.needsUpdate = true; }
  });

  let clock = 0, warm = 4, warmStep = 0, fogScene = null, disposed = false;
  const update = (time, delta) => {
    if (disposed) return;
    const dt = num(delta, 0.016);
    clock = num(time, clock + dt);
    uT.value = clock;
    clouds.rotation.y = clock * 0.0016;
    for (let i = 0; i < 3; i++) {
      const w = 0.24 + i * 0.05, p = clock * w + i * 2.1, ax = 1.7 + i * 0.6, az = 2.4 + i * 0.5;
      const z = bz + 3.6 + i * 0.5 + Math.sin(p) * az;
      D.position.set(cx(z) + Math.cos(p) * ax, WL - 0.2 - i * 0.05 + Math.sin(clock * 0.8 + i) * 0.03, z);
      D.rotation.set(0, Math.atan2(-Math.sin(p) * ax, Math.cos(p) * az) + Math.sin(clock * 5.5 + i * 2) * 0.16, 0);
      D.scale.setScalar(0.95 - i * 0.08);
      D.updateMatrix();
      fish.setMatrixAt(i, D.matrix);
    }
    fish.instanceMatrix.needsUpdate = true;
    // shadow box follows options.focus (Vector3 or Object3D) or the camera
    const f = options.focus && (options.focus.position || options.focus);
    if (f) want.set(f.x, 0, f.z); else if (camSeen) want.copy(camFocus);
    want.y = rd(want.x, want.z) < E ? 0 : land(want.x, want.z);
    if (focus.distanceTo(want) > 7) moveSun();
    // brief warm-up refreshes pick up buildings added after creation
    if (warm > 0) { warm -= dt; warmStep += dt; if (warmStep > 0.8) { warmStep = 0; sun.shadow.needsUpdate = true; } }
    if (!fogScene && options.fog !== false) {
      let s = group.parent;
      while (s && !s.isScene) s = s.parent;
      if (s) { fogScene = s; if (!s.fog) s.fog = fog; }
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (fogScene && fogScene.fog === fog) fogScene.fog = null;
    const geos = new Set();
    group.traverse((o) => { if (o.geometry) geos.add(o.geometry); if (o.isInstancedMesh && o.dispose) o.dispose(); });
    geos.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    if (sun.shadow.dispose) sun.shadow.dispose(); else if (sun.shadow.map) sun.shadow.map.dispose();
    if (group.parent) group.parent.remove(group);
    group.clear();
  };

  return { group, update, sitPoints, interactables, drawCalls, dispose };
}
