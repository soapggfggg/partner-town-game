// day-night.js - morning / noon / evening / night cycle for the Partner town.
// LIGHT ENHANCE: drives the quality module sun, hemisphere fill, fog, sky dome
// uniforms and exposure through smooth keyframes; lamps/windows glow at night
// via the lampGlow factor reported to options.onPhase(phase, lampGlow).
// MOTION GRAPHICS: stars fade in, moon rises, river mist at dawn (fog density).
// Plain Three.js, THREE passed in, no external assets, zero per-frame allocation.
// Default: 10 real minutes = 24 game hours, starting 16:30 golden afternoon.
const PI = Math.PI;

// Keyframes: hour, sun colour/intensity/elevation/azimuth, hemi sky/ground/int,
// fog colour/density, sky zenith/mid/warm, exposure, lampGlow, env intensity,
// star opacity. Azimuth 0 = south(+z), grows toward west; elevation in radians.
const KEYS = [
  { h: 0.0,  sun: 0xa8c6f2, sunI: 0.5, elev: 0.62, azim: 3.6, hemiSky: 0x3d5280, hemiGnd: 0x2a3a2e, hemiI: 0.55, fog: 0x2c3854, fogD: 0.0042, zen: 0x14224a, mid: 0x2a3f6e, warm: 0x3d4470, exp: 0.95, lamp: 1.0, env: 0.18, star: 1.0 },
  { h: 4.8,  sun: 0xa8c6f2, sunI: 0.45,  elev: 0.3,  azim: 4.4, hemiSky: 0x3d5280, hemiGnd: 0x2a3a2e, hemiI: 0.52, fog: 0x303c5c, fogD: 0.0048, zen: 0x16264e, mid: 0x2e4476, warm: 0x4a4a70, exp: 0.94, lamp: 1.0, env: 0.18, star: 0.9 },
  { h: 6.2,  sun: 0xffb37a, sunI: 1.15, elev: 0.1,  azim: -1.85, hemiSky: 0x93a8cc, hemiGnd: 0x5a6a52, hemiI: 0.62, fog: 0xc9c4c4, fogD: 0.0075, zen: 0x5d84b8, mid: 0xc4b8c4, warm: 0xffc79a, exp: 0.94, lamp: 0.55, env: 0.22, star: 0.12 },
  { h: 8.0,  sun: 0xffe3b8, sunI: 2.35, elev: 0.52, azim: -1.15, hemiSky: 0xbfe3f2, hemiGnd: 0x6f8f5a, hemiI: 1.05, fog: 0xc3cfdd, fogD: 0.0042, zen: 0x6c9fd2, mid: 0xbcd3ea, warm: 0xffe0bc, exp: 1.0, lamp: 0.06, env: 0.4, star: 0.0 },
  { h: 12.0, sun: 0xfff4e0, sunI: 2.9,  elev: 1.12, azim: -0.15, hemiSky: 0xcfeaf8, hemiGnd: 0x7a9a62, hemiI: 1.18, fog: 0xc9d8e8, fogD: 0.0034, zen: 0x5d9bd8, mid: 0xc2dcf2, warm: 0xfff0d4, exp: 1.02, lamp: 0.0, env: 0.46, star: 0.0 },
  { h: 16.5, sun: 0xfff0d8, sunI: 2.6,  elev: 0.58, azim: 0.72, hemiSky: 0xbfe3f2, hemiGnd: 0x6f8f5a, hemiI: 1.1, fog: 0xb9bedb, fogD: 0.0045, zen: 0x6c9fd2, mid: 0xbcd3ea, warm: 0xffd9b8, exp: 1.0, lamp: 0.12, env: 0.4, star: 0.0 },
  { h: 18.4, sun: 0xff9a52, sunI: 1.7,  elev: 0.16, azim: 1.62, hemiSky: 0x8d94c4, hemiGnd: 0x55604e, hemiI: 0.78, fog: 0xc4a8b8, fogD: 0.005, zen: 0x4a6396, mid: 0xb08bb0, warm: 0xffab6e, exp: 0.96, lamp: 0.65, env: 0.26, star: 0.05 },
  { h: 19.6, sun: 0xd97a6a, sunI: 0.55, elev: 0.02, azim: 1.95, hemiSky: 0x4a5484, hemiGnd: 0x36402f, hemiI: 0.5, fog: 0x6a6288, fogD: 0.0056, zen: 0x26355e, mid: 0x5c5484, warm: 0xd98a6e, exp: 0.88, lamp: 1.0, env: 0.16, star: 0.45 },
  { h: 21.0, sun: 0xa8c6f2, sunI: 0.48, elev: 0.55, azim: 2.9, hemiSky: 0x3d5280, hemiGnd: 0x2a3a2e, hemiI: 0.55, fog: 0x2c3854, fogD: 0.0042, zen: 0x14224a, mid: 0x2a3f6e, warm: 0x3d4470, exp: 0.95, lamp: 1.0, env: 0.18, star: 1.0 },
  { h: 24.0, sun: 0xa8c6f2, sunI: 0.5, elev: 0.62, azim: 3.6, hemiSky: 0x3d5280, hemiGnd: 0x2a3a2e, hemiI: 0.55, fog: 0x2c3854, fogD: 0.0042, zen: 0x14224a, mid: 0x2a3f6e, warm: 0x3d4470, exp: 0.95, lamp: 1.0, env: 0.18, star: 1.0 }
];
const COL_FIELDS = ['sun', 'hemiSky', 'hemiGnd', 'fog', 'zen', 'mid', 'warm'];
const NUM_FIELDS = ['sunI', 'elev', 'azim', 'hemiI', 'fogD', 'exp', 'lamp', 'env', 'star'];

function phaseFor(h) {
  if (h < 5.4 || h >= 20.4) return 'night';
  if (h < 7.2) return 'dawn';
  if (h < 10.5) return 'morning';
  if (h < 15.5) return 'noon';
  if (h < 17.8) return 'afternoon';
  if (h < 19.2) return 'evening';
  return 'dusk';
}

export function createDayNight(THREE, scene, quality, options = {}) {
  const q = quality || {};
  const sun = q.sun || (scene && scene.getObjectByName && scene.getObjectByName('townSun')) || null;
  const hemi = (scene && scene.getObjectByName && scene.getObjectByName('townFill')) || null;
  const sky = (scene && scene.getObjectByName && scene.getObjectByName('skyDome')) || null;
  const skyU = sky && sky.material && sky.material.uniforms ? sky.material.uniforms : null;
  const renderer = options.renderer || null;
  const cycleMinutes = options.cycleMinutes || 10;
  const onPhase = typeof options.onPhase === 'function' ? options.onPhase : null;

  // pre-converted keyframe colours (no per-frame allocation)
  for (const k of KEYS) for (const f of COL_FIELDS) if (typeof k[f] === 'number') k[f] = new THREE.Color(k[f]);
  const cur = {};
  for (const f of COL_FIELDS) cur[f] = new THREE.Color();
  for (const f of NUM_FIELDS) cur[f] = 0;
  const sunDir = new THREE.Vector3();

  // stars + moon (own additions, fade with night)
  const group = new THREE.Group(); group.name = 'day-night';
  let starMat = null, moonMat = null, moon = null;
  {
    const N = 900, pts = new Float32Array(N * 3);
    let s = 1234; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < N; i++) {
      const a = rnd() * PI * 2, e = Math.asin(rnd() * 0.96 + 0.04), r = 420;
      pts[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pts[i * 3 + 1] = Math.sin(e) * r;
      pts[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    starMat = new THREE.PointsMaterial({ color: 0xdce8ff, size: 1.6, sizeAttenuation: false,
      transparent: true, opacity: 0, depthWrite: false, fog: false });
    const stars = new THREE.Points(g, starMat);
    stars.name = 'night-stars'; stars.frustumCulled = false; stars.renderOrder = 999;
    group.add(stars);
    moonMat = new THREE.MeshBasicMaterial({ color: 0xf2ecd8, transparent: true, opacity: 0, fog: false });
    moon = new THREE.Mesh(new THREE.CircleGeometry(16, 24), moonMat);
    moon.name = 'moon'; moon.frustumCulled = false; moon.renderOrder = 998;
    group.add(moon);
  }
  if (scene && scene.add) scene.add(group);

  let hours = options.startHour !== undefined ? options.startHour : 16.5;
  let phase = '', lampGlow = 0, lastLampSent = -1;

  function apply() {
    const h = ((hours % 24) + 24) % 24;
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (h >= KEYS[i].h && h <= KEYS[i + 1].h) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    }
    let t = b.h > a.h ? (h - a.h) / (b.h - a.h) : 0;
    t = t * t * (3 - 2 * t); // smoothstep between keyframes
    for (const f of COL_FIELDS) cur[f].lerpColors(a[f], b[f], t);
    for (const f of NUM_FIELDS) cur[f] = a[f] + (b[f] - a[f]) * t;
    lampGlow = cur.lamp;

    const ce = Math.cos(cur.elev);
    sunDir.set(Math.sin(cur.azim) * ce, Math.sin(cur.elev), Math.cos(cur.azim) * ce).normalize();
    if (sun) {
      sun.color.copy(cur.sun); sun.intensity = cur.sunI;
      const target = sun.target ? sun.target.position : null;
      sun.position.copy(sunDir).multiplyScalar(120);
      if (target) sun.position.add(target);
      sun.castShadow = cur.sunI > 0.7; // moonlight: no shadow pass at night (cheaper + softer)
    }
    if (hemi) {
      hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGnd);
      hemi.intensity = cur.hemiI;
    }
    if (scene) {
      if (scene.fog && scene.fog.color) { scene.fog.color.copy(cur.fog); scene.fog.density = cur.fogD; }
      if (scene.environmentIntensity !== undefined) scene.environmentIntensity = cur.env;
    }
    if (skyU) {
      if (skyU.uZenith) skyU.uZenith.value.copy(cur.zen);
      if (skyU.uMid) skyU.uMid.value.copy(cur.mid);
      if (skyU.uWarm) skyU.uWarm.value.copy(cur.warm);
      if (skyU.uFog) skyU.uFog.value.copy(cur.fog);
      if (skyU.uSunCol) skyU.uSunCol.value.copy(cur.sun);
      if (skyU.uSunDir) skyU.uSunDir.value.copy(sunDir);
    }
    if (renderer) renderer.toneMappingExposure = cur.exp;
    if (starMat) starMat.opacity = cur.star * 0.95;
    if (moonMat && moon) {
      moonMat.opacity = cur.star;
      moon.position.copy(sunDir).multiplyScalar(400);
      moon.lookAt(0, 0, 0);
      moon.visible = cur.star > 0.02;
    }
    const p = phaseFor(h);
    if (p !== phase || Math.abs(lampGlow - lastLampSent) > 0.05) {
      phase = p; lastLampSent = lampGlow;
      if (onPhase) onPhase(phase, lampGlow);
    }
  }

  function setTime(h) { hours = h; apply(); }
  function getTime() { return ((hours % 24) + 24) % 24; }
  function update(time, delta) {
    if (!options.paused) hours += (Math.min(delta || 0, 0.1) * 24) / (cycleMinutes * 60);
    apply();
  }
  function dispose() {
    if (scene && scene.remove) scene.remove(group);
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  apply();
  const api = { setTime, getTime, update, dispose };
  Object.defineProperty(api, 'phase', { get: () => phase });
  Object.defineProperty(api, 'lampGlow', { get: () => lampGlow });
  return api;
}
