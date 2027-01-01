// quality.js - lighting, sky, IBL, fog, post chain and realism pass for the town.
// Usage: const q = createQuality(THREE, renderer, scene, camera, config, { quality: 'smooth' });
//        each frame: q.update(time, delta); q.composer.render(delta);
// Create the renderer with antialias:false, the composer does its own AA.
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const BLOOM = { strength: 0.32, radius: 0.5, threshold: 0.85 };
const LOOK = {
  sun: '#fff0d8', sunIntensity: 2.6,
  hemiSky: '#bfe3f2', hemiGround: '#6f8f5a', hemiIntensity: 1.1,
  envIntensity: 0.4, exposure: 1.0,
  fog: '#b9bedb', fogDensity: 0.0045,
  zenith: '#6c9fd2', mid: '#bcd3ea', warm: '#ffd9b8',
  gradeHigh: '#fff5df', gradeShadow: '#514f73'
};

// ---------------------------------------------------------------- sky dome
const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  // rotation only, pushed to the far plane: never clipped by camera.far
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uZenith, uMid, uWarm, uFog, uSunCol, uSunDir;
uniform float uTime;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float s = max(dot(d, uSunDir), 0.0);
  float toSun = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4));
  vec3 c = mix(uMid, uZenith, smoothstep(0.1, 0.75, h));
  c = mix(c, uWarm, exp(-max(h, 0.0) * 7.0) * (0.45 + 0.45 * toSun));
  // thin high spring cloud, three octaves, only above the horizon
  if (h > 0.03) {
    vec2 q = d.xz / (h + 0.18) * vec2(1.1, 1.9) + uTime * vec2(0.006, 0.002);
    float n = vnoise(q) * 0.55 + vnoise(q * 2.1 + 7.3) * 0.29 + vnoise(q * 4.3 + 3.1) * 0.16;
    float cov = smoothstep(0.46, 0.8, n) * smoothstep(0.03, 0.26, h);
    vec3 cloud = mix(vec3(0.62, 0.63, 0.73), vec3(0.86, 0.79, 0.71), 0.35 + 0.65 * toSun);
    c = mix(c, cloud, cov * 0.62);
  }
  c = mix(uFog, c, smoothstep(-0.06, 0.02, h));
  c += uSunCol * (pow(s, 6.0) * 0.1 + pow(s, 90.0) * 0.35 + smoothstep(0.9993, 0.9998, s) * 5.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeSky(THREE, sunDir, fogColor) {
  const material = new THREE.ShaderMaterial({
    name: 'skyDome', side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    uniforms: {
      uZenith: { value: new THREE.Color(LOOK.zenith) },
      uMid: { value: new THREE.Color(LOOK.mid) },
      uWarm: { value: new THREE.Color(LOOK.warm) },
      uFog: { value: fogColor.clone() },
      uSunCol: { value: new THREE.Color(LOOK.sun) },
      uSunDir: { value: sunDir.clone() },
      uTime: { value: 0 }
    }
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  sky.name = 'skyDome';
  sky.frustumCulled = false;
  sky.renderOrder = 1000; // last opaque: hidden sky pixels cost nothing
  sky.matrixAutoUpdate = false;
  sky.userData.noRealism = true;
  sky.raycast = () => {};
  return sky;
}

// ---------------------------------------------------------------- procedural IBL
// RoomEnvironment idea, but an outdoor street: sky gradient, green ground bounce,
// one warm sun panel and two soft facade bounce panels. Baked once to PMREM.
function buildEnvironment(THREE, renderer, sunDir) {
  const env = new THREE.Scene();
  const dome = new THREE.SphereGeometry(10, 24, 16);
  const pos = dome.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color(LOOK.zenith);
  const mid = new THREE.Color(LOOK.mid);
  const warm = new THREE.Color(LOOK.warm);
  const ground = new THREE.Color(LOOK.hemiGround).lerp(new THREE.Color('#a39a8c'), 0.5).multiplyScalar(0.55);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 10;
    if (h < -0.02) c.copy(ground);
    else c.copy(mid).lerp(zenith, Math.min(1, Math.max(0, h * 1.3))).lerp(warm, Math.exp(-Math.max(h, 0) * 6) * 0.7);
    c.toArray(colors, i * 3);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const trash = [dome];
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  trash.push(domeMat);
  env.add(new THREE.Mesh(dome, domeMat));
  const box = new THREE.BoxGeometry(1, 1, 1);
  trash.push(box);
  const panel = (color, power, x, y, z, sx, sy, sz) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    const mesh = new THREE.Mesh(box, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    env.add(mesh);
    trash.push(m);
  };
  panel(LOOK.sun, 5, sunDir.x * 8, sunDir.y * 8, sunDir.z * 8, 2.2, 2.2, 2.2);
  panel('#e6d6bd', 0.7, 8.5, 0.6, 0, 0.3, 2.6, 9);
  panel('#cdbfae', 0.5, -8.5, 0.6, 0, 0.3, 2.6, 9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.04, 0.1, 50);
  pmrem.dispose();
  for (const t of trash) t.dispose();
  return target;
}

// ---------------------------------------------------------------- film grade
// Runs on linear HDR before OutputPass, so ACES still rolls highlights off.
function gradeShader(THREE) {
  return {
    name: 'TownFilmGrade',
    uniforms: {
      tDiffuse: { value: null },
      uHigh: { value: new THREE.Color(LOOK.gradeHigh) },
      uShadow: { value: new THREE.Color(LOOK.gradeShadow) },
      uAspect: { value: 1 },
      uSaturation: { value: 1.1 },
      uVignette: { value: 0.24 }
    },
    vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec3 uHigh, uShadow;
uniform float uAspect, uSaturation, uVignette;
const vec3 W = vec3(0.2126, 0.7152, 0.0722);
void main() {
  vec3 c = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
  float l = dot(c, W);
  float t = smoothstep(0.08, 0.72, l / (l + 0.35));
  // luma-normalised tints: hue moves, brightness does not
  vec3 sh = mix(vec3(1.0), uShadow / dot(uShadow, W), 0.2);
  vec3 hi = mix(vec3(1.0), uHigh / dot(uHigh, W), 0.6);
  c *= mix(sh, hi, t);
  c += uShadow * 0.014 * (1.0 - t);
  l = dot(c, W);
  c = max(mix(vec3(l), c, uSaturation), vec3(0.0));
  vec2 q = (vUv - 0.5) * (uAspect > 1.0 ? vec2(1.0, 1.0 / uAspect) : vec2(uAspect, 1.0));
  c *= 1.0 - uVignette * smoothstep(0.06, 0.42, dot(q, q) * 1.6);
  // tiny static dither hides sky banding
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  c += c * (n - 0.5) * 0.012;
  gl_FragColor = vec4(c, 1.0);
}`
  };
}

// ---------------------------------------------------------------- helpers
function isWeakDevice() {
  if (typeof navigator === 'undefined') return true;
  return (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
}

function toVec3(THREE, v) {
  if (Array.isArray(v)) return v.length > 2 ? new THREE.Vector3(v[0], v[1], v[2]) : new THREE.Vector3(v[0] || 0, 0, v[1] || 0);
  if (v && typeof v === 'object') return new THREE.Vector3(v.x || 0, v.y || 0, v.z || 0);
  return new THREE.Vector3();
}

// HDR target type and MSAA count the GPU really supports
function targetSupport(THREE, renderer, wanted) {
  const ext = renderer.extensions;
  const hdr = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
  const gl = renderer.getContext();
  const list = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const max = list && list.length ? list[0] : 0;
  return { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: Math.min(wanted, max) };
}

// ---------------------------------------------------------------- createQuality
// options: quality 'smooth'|'pretty', center, shadowRadius, sunDirection,
//          fogDensity, pixelRatio (always capped at 1.5)
export function createQuality(THREE, renderer, scene, camera, config = {}, options = {}) {
  const cfg = config || {};
  const pretty = options.quality === 'pretty';
  const weak = isWeakDevice();
  const cap = Math.min(1.5, options.pixelRatio || (pretty ? 1.5 : weak ? 1 : 1.25));

  const before = {
    toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
    colorSpace: renderer.outputColorSpace, shadows: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type, fog: scene.fog, background: scene.background,
    environment: scene.environment, envIntensity: scene.environmentIntensity
  };

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // --- lights
  const center = toVec3(THREE, options.center || cfg.shadowCenter || cfg.townCenter || cfg.center);
  const radius = options.shadowRadius || cfg.shadowRadius || 34;
  const sunDir = options.sunDirection ? toVec3(THREE, options.sunDirection) : new THREE.Vector3(-0.5, 0.58, 0.64);
  if (sunDir.lengthSq() < 1e-6) sunDir.set(-0.5, 0.58, 0.64);
  sunDir.normalize();

  const sun = new THREE.DirectionalLight(LOOK.sun, LOOK.sunIntensity);
  sun.name = 'townSun';
  const dist = radius * 2 + 10;
  sun.position.copy(center).addScaledVector(sunDir, dist);
  sun.target.position.copy(center);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.set(pretty ? 2048 : 1024, pretty ? 2048 : 1024);
  // fit the box to the projected town disc plus about 14 m of roofs and trees
  const sinE = Math.max(0.1, sunDir.y);
  const cosE = Math.sqrt(Math.max(0, 1 - sinE * sinE));
  const sc = shadow.camera;
  sc.left = -radius;
  sc.right = radius;
  sc.top = radius * sinE + 14 * cosE;
  sc.bottom = -(radius * sinE + 3);
  sc.near = Math.max(1, dist - radius * 1.35);
  sc.far = dist + radius * 1.35;
  sc.updateProjectionMatrix();
  shadow.bias = -0.0004;
  shadow.normalBias = 0.03;
  shadow.radius = 2.5;
  shadow.autoUpdate = pretty; // smooth refreshes at ~12 Hz in update()
  shadow.needsUpdate = true;

  const hemi = new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemiIntensity);
  hemi.name = 'townFill';
  scene.add(sun, sun.target, hemi);

  // --- atmosphere and IBL
  const fogColor = new THREE.Color(LOOK.fog);
  scene.fog = new THREE.FogExp2(fogColor, options.fogDensity || LOOK.fogDensity);
  scene.background = null;
  const sky = makeSky(THREE, sunDir, fogColor);
  scene.add(sky);
  let envTarget = buildEnvironment(THREE, renderer, sunDir);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = LOOK.envIntensity;

  // --- composer. Smooth: MSAA x2 on the scene target. Pretty: bloom + SMAA.
  const size = renderer.getSize(new THREE.Vector2());
  const support = targetSupport(THREE, renderer, 2);
  const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
    type: support.type, depthBuffer: false, samples: 0
  });
  const composer = new EffectComposer(renderer, target);
  composer.renderTarget2.depthBuffer = true;
  composer.renderTarget2.samples = pretty ? 0 : support.samples;
  // The scene must always land in target 2, the only one with depth and MSAA.
  const baseRender = composer.render.bind(composer);
  composer.render = (delta) => {
    composer.writeBuffer = composer.renderTarget1;
    composer.readBuffer = composer.renderTarget2;
    baseRender(delta);
  };
  composer.addPass(new RenderPass(scene, camera));
  if (pretty) {
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
  }
  const grade = new ShaderPass(gradeShader(THREE));
  composer.addPass(grade);
  if (pretty) composer.addPass(new SMAAPass(Math.max(1, size.x), Math.max(1, size.y)));
  composer.addPass(new OutputPass());

  function resize(w, h) {
    w = Math.max(1, Math.floor(w));
    h = Math.max(1, Math.floor(h));
    const ratio = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, cap);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    grade.uniforms.uAspect.value = w / h;
    if (camera.isPerspectiveCamera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  resize(
    size.x || (typeof window !== 'undefined' ? window.innerWidth : 1),
    size.y || (typeof window !== 'undefined' ? window.innerHeight : 1)
  );

  let shadowClock = 0;
  function update(time, delta) {
    const dt = Math.min(Math.max(delta || 0, 0), 0.1);
    sky.material.uniforms.uTime.value = time || 0;
    if (!shadow.autoUpdate) {
      shadowClock += dt;
      if (shadowClock >= 0.08) {
        shadowClock %= 0.08;
        shadow.needsUpdate = true;
      }
    }
  }

  // phones drop the GL context in the background: re-bake the IBL on return
  const canvas = renderer.domElement;
  const onRestored = () => {
    envTarget.dispose();
    envTarget = buildEnvironment(THREE, renderer, sunDir);
    scene.environment = envTarget.texture;
    shadow.needsUpdate = true;
  };
  canvas.addEventListener('webglcontextrestored', onRestored);

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextrestored', onRestored);
    scene.remove(sun, sun.target, hemi, sky);
    sun.dispose();
    hemi.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
    for (const pass of composer.passes) if (pass.dispose) pass.dispose();
    composer.dispose();
    envTarget.dispose();
    if (detailTexture) detailTexture.dispose();
    scene.fog = before.fog;
    scene.background = before.background;
    scene.environment = before.environment;
    scene.environmentIntensity = before.envIntensity;
    renderer.toneMapping = before.toneMapping;
    renderer.toneMappingExposure = before.exposure;
    renderer.outputColorSpace = before.colorSpace;
    renderer.shadowMap.enabled = before.shadows;
    renderer.shadowMap.type = before.shadowType;
  }

  return { composer, sun, update, resize, dispose };
}

// ---------------------------------------------------------------- surface detail
// One shared 256px tiling texture: R fine grain, G broad weathering, B rain streaks.
let detailTexture = null;
function getDetailTexture(THREE) {
  if (detailTexture) return detailTexture;
  const N = 256;
  const hash = (x, y, seed) => {
    let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (px, py, perX, perY, seed) => {
    const x = (px / N) * perX, y = (py / N) * perY;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    let fx = x - x0, fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % perX, y1 = (y0 + 1) % perY;
    const a = hash(x0, y0, seed), b = hash(x1, y0, seed);
    const c = hash(x0, y1, seed), d = hash(x1, y1, seed);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const fine = noise(x, y, 32, 32, 1) * 0.35 + noise(x, y, 64, 64, 2) * 0.35 + noise(x, y, 128, 128, 3) * 0.3;
      const broad = noise(x, y, 4, 4, 4) * 0.5 + noise(x, y, 9, 9, 5) * 0.3 + noise(x, y, 21, 21, 6) * 0.2;
      const streak = noise(x, y, 64, 3, 7) * 0.6 + noise(x, y, 128, 6, 8) * 0.4;
      data[i] = fine * 255;
      data[i + 1] = broad * 255;
      data[i + 2] = streak * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.name = 'realismDetail';
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  detailTexture = t;
  return t;
}

// Projects the detail by face direction in scaled object space: needs no UVs and
// does not swim on moving trains. All patched materials share one program key.
function detailPatch(texture, amount) {
  return function (shader) {
    shader.uniforms.uDetail = { value: texture };
    shader.uniforms.uDetailAmt = { value: amount };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vRp;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec3 rP = transformed;
#ifdef USE_INSTANCING
  rP = (instanceMatrix * vec4(rP, 1.0)).xyz;
#endif
vRp = rP * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRp;
uniform sampler2D uDetail;
uniform float uDetailAmt;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 rDx = dFdx(vRp), rDy = dFdy(vRp);
vec3 rN = abs(cross(rDx, rDy));
bool rTop = rN.y >= max(rN.x, rN.z);
vec2 rU, rA, rB;
if (rTop) { rU = vRp.xz; rA = rDx.xz; rB = rDy.xz; }
else if (rN.x > rN.z) { rU = vRp.zy; rA = rDx.zy; rB = rDy.zy; }
else { rU = vRp.xy; rA = rDx.xy; rB = rDy.xy; }
vec4 rFine = textureGrad(uDetail, rU * 0.7, rA * 0.7, rB * 0.7);
float rBroad = textureGrad(uDetail, rU * 0.09 + 0.37, rA * 0.09, rB * 0.09).g;
float rV = (rFine.r - 0.5) * 0.8 + (rBroad - 0.5) + (rTop ? 0.0 : (rFine.b - 0.5) * 0.6);
diffuseColor.rgb *= max(0.0, 1.0 + rV * uDetailAmt);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor - rV * 0.12, 0.05, 1.0);`);
  };
}

// ---------------------------------------------------------------- applyRealism
const KINDS = [
  ['water', /water|river|pond|puddle/i],
  ['glass', /glass|window|pane\b/i],
  ['leaf', /leaf|leaves|foliage|grass|petal|blossom|flower|sakura|bush|hedge|canopy/i],
  ['skin', /skin|\bhair|_hair|\beyes?\b/i],
  ['wood', /wood|timber|plank|bark|trunk|bridge|beam|bench|lattice/i],
  ['metal', /metal|steel|iron|chrome|alumin|rail/i],
  ['roof', /roof|kawara|tile/i],
  ['stone', /stone|rock|concrete|asphalt|road|pav|kerb|curb|gravel|ground/i],
  ['plaster', /plaster|wall|stucco|facade/i],
  ['cloth', /cloth|fabric|noren|awning|curtain/i]
];
const ROUGH = { wood: 0.82, roof: 0.76, stone: 0.9, plaster: 0.93, cloth: 0.95, leaf: 0.85, any: 0.86 };
const DETAIL = { wood: 0.3, roof: 0.28, stone: 0.34, plaster: 0.2, cloth: 0.16, any: 0.24 };
const COPY = ['color', 'map', 'alphaMap', 'aoMap', 'aoMapIntensity', 'lightMap', 'lightMapIntensity', 'normalMap',
  'normalScale', 'bumpMap', 'bumpScale', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity',
  'alphaTest', 'alphaToCoverage', 'side', 'shadowSide', 'vertexColors', 'depthWrite', 'depthTest', 'blending',
  'flatShading', 'wireframe', 'fog', 'visible', 'toneMapped', 'dithering', 'premultipliedAlpha', 'polygonOffset',
  'polygonOffsetFactor', 'polygonOffsetUnits', 'forceSinglePass'];
const MAPS = ['map', 'emissiveMap', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'];
const FAR = /mountain|\bhills?\b|backdrop|skyline|cloud|\bsky/i;
const LITTER = /grass|petal|flower|decal|puddle/i;

const converted = new WeakMap(); // old material -> shared standard material
const tuned = new WeakSet();
const fixedTextures = new WeakSet();

function kindOf(material, mesh) {
  for (const name of [material.name, mesh.name]) {
    if (!name) continue;
    for (const [kind, re] of KINDS) if (re.test(name)) return kind;
  }
  return 'any';
}

const hasCustomShader = (m) => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');

function isGlow(m) {
  if (m.userData.glow) return true;
  if (!m.emissive) return false;
  const e = m.emissive;
  return (e.r * 0.2126 + e.g * 0.7152 + e.b * 0.0722) * m.emissiveIntensity > 0.5;
}

function toStandard(THREE, m, mesh) {
  if (converted.has(m)) return converted.get(m);
  const lit = m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
  // unlit materials used for real effects stay unlit
  const flat = m.isMeshBasicMaterial && m.blending === THREE.NormalBlending && m.depthWrite && m.toneMapped &&
    !m.userData.glow && !(m.transparent && !m.alphaTest) && !FAR.test(m.name + ' ' + mesh.name);
  if (!(lit || flat) || hasCustomShader(m)) return m;
  const s = new THREE.MeshStandardMaterial({ name: m.name, roughness: 1, metalness: 0 });
  for (const k of COPY) {
    const v = m[k];
    if (v === undefined) continue;
    if (v && (v.isColor || v.isVector2)) s[k].copy(v);
    else s[k] = v;
  }
  s.userData = { ...m.userData };
  converted.set(m, s);
  m.dispose(); // frees only its GPU program
  return s;
}

function fixTextures(THREE, m) {
  for (const slot of MAPS) {
    const t = m[slot];
    if (!t || !t.isCanvasTexture || fixedTextures.has(t)) continue;
    fixedTextures.add(t);
    if (!t.image || !t.image.width) continue; // canvas already released
    const space = slot === 'map' || slot === 'emissiveMap' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    const mips = t.minFilter === THREE.LinearFilter;
    if (t.anisotropy >= 4 && t.colorSpace === space && !mips) continue;
    t.anisotropy = Math.max(4, t.anisotropy);
    t.colorSpace = space;
    if (mips) {
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
    }
    t.dispose(); // storage is immutable once uploaded
    t.needsUpdate = true;
  }
}

const hsl = { h: 0, s: 0, l: 0 };
function tuneMaterial(THREE, m, mesh, kind, moving) {
  if (tuned.has(m)) return;
  tuned.add(m);
  fixTextures(THREE, m);
  if (!m.isMeshStandardMaterial) return;
  if (m.transmission > 0) { // transmission re-renders the scene: too dear on phones
    m.transmission = 0;
    m.transparent = true;
    m.opacity = Math.min(m.opacity, 0.38);
    m.depthWrite = false;
    m.needsUpdate = true;
  }
  if (isGlow(m) || kind === 'water' || kind === 'glass' || kind === 'skin') return;
  if (kind === 'metal' || m.metalness > 0.5) {
    if (!m.roughnessMap) m.roughness = Math.min(0.7, Math.max(0.35, m.roughness));
    return;
  }
  if (!m.metalnessMap) m.metalness = 0;
  if (!m.roughnessMap && (m.roughness < 0.75 || m.roughness > 0.95)) m.roughness = ROUGH[kind];
  // pull toy-bright plain paint back to believable pigment
  if (!m.map && !m.vertexColors) {
    m.color.getHSL(hsl, THREE.SRGBColorSpace);
    if (hsl.s > 0.72 || hsl.l > 0.9) {
      m.color.setHSL(hsl.h, Math.min(hsl.s, 0.72), Math.min(hsl.l, 0.9), THREE.SRGBColorSpace);
    }
  }
  if (!m.map && kind !== 'leaf' && !m.transparent && !moving && !hasCustomShader(m)) {
    m.onBeforeCompile = detailPatch(getDetailTexture(THREE), DETAIL[kind]);
    m.needsUpdate = true;
  }
}

function setShadows(THREE, mesh, materials, kinds, box) {
  const name = mesh.name + ' ' + materials.map((m) => m.name).join(' ');
  if (FAR.test(name)) {
    mesh.castShadow = mesh.receiveShadow = false;
    return;
  }
  const solid = materials.some((m, i) =>
    kinds[i] !== 'water' && kinds[i] !== 'glass' && !isGlow(m) && !(m.transparent && !m.alphaTest));
  let cast = solid && !LITTER.test(name);
  if (cast && !mesh.isInstancedMesh && !mesh.isBatchedMesh && !mesh.isSkinnedMesh) {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld);
    const x = box.max.x - box.min.x, y = box.max.y - box.min.y, z = box.max.z - box.min.z;
    const ground = y < 0.08 && Math.max(x, z) > 3 && box.max.y < 1;
    if (ground || Math.max(x, y, z) < 0.15) cast = false;
  }
  const user = mesh.userData;
  mesh.castShadow = typeof user.castShadow === 'boolean' ? user.castShadow : cast;
  mesh.receiveShadow = typeof user.receiveShadow === 'boolean' ? user.receiveShadow : solid || kinds.includes('water');
}

// Call once after the town is built, and again on anything added later.
// Opt out with object.userData.noRealism = true (skips the whole subtree).
export function applyRealism(THREE, root) {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  const walk = (o) => {
    if (o.userData.noRealism) return;
    if (o.isMesh && o.material && o.geometry && o.geometry.attributes.position) {
      const many = Array.isArray(o.material);
      const list = (many ? o.material : [o.material]).map((m) => toStandard(THREE, m, o));
      o.material = many ? list : list[0];
      if (!o.geometry.attributes.normal && list.some((m) => m.isMeshStandardMaterial)) o.geometry.computeVertexNormals();
      const moving = !!o.isSkinnedMesh || !!o.isBatchedMesh ||
        (!!o.isInstancedMesh && o.instanceMatrix.usage === THREE.DynamicDrawUsage);
      const kinds = list.map((m) => kindOf(m, o));
      list.forEach((m, i) => tuneMaterial(THREE, m, o, kinds[i], moving));
      setShadows(THREE, o, list, kinds, box);
    }
    for (const child of o.children) walk(child);
  };
  walk(root);
  return root;
}

// ---------------------------------------------------------------- glow
// Shared per colour. Emission is scaled so its luminance sits near 1.3, just over
// the 0.85 bloom threshold: a soft paper-lantern halo, never a white blob.
const glowCache = new Map();
export function makeGlowMaterial(THREE, colour = '#ffc978') {
  const base = new THREE.Color(colour);
  const key = base.getHex();
  if (glowCache.has(key)) return glowCache.get(key);
  const emissive = base.clone().lerp(new THREE.Color('#fff0d0'), 0.25);
  const luma = emissive.r * 0.2126 + emissive.g * 0.7152 + emissive.b * 0.0722;
  const m = new THREE.MeshStandardMaterial({
    name: 'glow_' + base.getHexString(),
    color: base.clone().multiplyScalar(0.35),
    emissive,
    emissiveIntensity: 1.3 / luma,
    roughness: 0.8,
    metalness: 0
  });
  m.userData.glow = true;
  glowCache.set(key, m);
  return m;
}
