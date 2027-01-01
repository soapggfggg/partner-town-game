// engine.js - player, camera, input, collision, interactions, HUD and quality governor.
// GRAPHIC ENHANCE: governor picks smooth / pretty and the render scale from real frame times.
// MOTION GRAPHICS: third-person follow camera, orbit drag, pinch zoom, sit / drive / ride.
// Plain Three.js passed in; world data comes from town-links.js. Nothing allocates per frame.
import { createCharacter } from './character.js';
export { createCharacter };
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- device and governor
export function readDevice(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4, touch = matchMedia('(pointer:coarse)').matches;
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu), big = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) >= 8192;
  const fast = /apple (gpu|m\d|a1[6-9])|rtx|gtx 1[06-9]|radeon (rx|pro)|\barc\b|adreno.*(7[3-9]\d|8\d\d)|immortalis|mali-g7[12]\d/i.test(gpu);
  return { gpu, touch, software, weak: software || mem <= 4 || cores <= 4, strong: !software && big && fast && mem >= 8 };
}

// Each step is [tier, pixel ratio cap]. Auto walks this ladder; manual modes stay in their tier.
const LADDER = [['smooth', 0.65], ['smooth', 0.8], ['smooth', 0.95], ['smooth', 1.15], ['pretty', 1], ['pretty', 1.25], ['pretty', 1.5], ['pretty', 2]]; // smooth cap 1.15: frame rate over pixels on cheap phones
export function createGovernor(device, apply, notify) {
  const dpr = window.devicePixelRatio || 1, top = dpr >= 2 ? 7 : dpr >= 1.5 ? 6 : 4;
  const g = { mode: 'auto', hi: false, fps: 60, level: device.software ? 0 : device.weak ? 2 : device.strong ? top : device.touch ? 3 : 4 };
  let hold = 4000, acc = 0, n = 0, bad = 0, good = 0, ceil = top, probe = 0, budget = 21.5;
  const range = () => (g.mode === 'smooth' ? [0, 3] : g.mode === 'pretty' ? [4, top] : [0, ceil]);
  const ratio = () => {
    if (g.hi) return clamp(Math.sqrt(3840 * 2160 / (innerWidth * innerHeight)), 1, 4);
    return Math.min(dpr, LADDER[g.level][1]);
  };
  g.send = () => { hold = 2500; acc = n = bad = good = 0; apply(g.hi ? 'pretty' : LADDER[g.level][0], ratio()); };
  const go = (l) => { const r = range(); l = clamp(l, r[0], r[1]); if (l === g.level) return false; g.level = l; g.send(); return true; };
  g.setMode = (m) => { g.mode = m; if (m !== 'pretty') g.hi = false; if (m === 'auto') ceil = top; const r = range(); g.level = m === 'pretty' ? Math.max(g.level, Math.min(5, top)) : clamp(g.level, r[0], r[1]); g.send(); };
  g.setHi = (v) => { g.hi = v && device.strong; if (g.hi) g.mode = 'pretty'; if (g.mode === 'pretty') g.level = Math.max(4, g.level); g.send(); };
  g.pause = (ms) => { hold = Math.max(hold, ms); acc = n = 0; };
  g.tick = (ms) => {
    if (ms > 400) return g.pause(1000); // tab was hidden
    if (hold > 0) { hold -= ms; return; }
    acc += ms; n++; if (acc < 1500) return;
    const avg = acc / n; acc = n = 0; g.fps = Math.round(1000 / avg); if (avg < 14) budget = Math.min(budget, 13.2); else if (avg > 15 && budget < 21.5 && Math.abs(avg - 16.7) < 1.6) budget = 21.5; // 90/120 Hz screens: aim under 13.2 ms so 70-90 fps is reachable; 60 Hz screens keep the 21.5 ms budget (fps is capped by the display)
    if (probe) { // did the last step down help? a fixed 30 Hz display (low power mode) never will
      if (avg > probe * 0.95 && Math.abs(avg - 33.3) < 2.5) { budget = 37; probe = 0; go(g.level + 1); return; }
      probe = 0;
    }
    if (avg > budget) { bad++; good = 0; } else { good = avg < budget * 0.84 ? good + 1 : 0; bad = 0; }
    if (bad >= 2) {
      if (g.hi) { if (avg > 42) { g.hi = false; notify('4K was too heavy here, back to Pretty', '4Kは重いため標準に戻しました'); g.send(); } bad = 0; return; }
      ceil = Math.max(0, g.mode === 'auto' ? g.level - 1 : ceil); if (go(g.level - 1)) probe = avg; bad = 0;
    } else if (good >= 8) { good = 0; if (!g.hi) go(g.level + 1); }
  };
  return g;
}

// ---------------------------------------------------------------- input
function createInput(canvas) {
  const keys = new Set(), I = { x: 0, y: 0, run: false, dx: 0, dy: 0, zoom: 0, dragged: 0, enabled: false, onAction: null, onChat: null, onCam: null };
  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement ? document.activeElement.tagName : '');
  addEventListener('keydown', (e) => {
    if (!I.enabled || typing() || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Enter' || e.code === 'KeyT') { if (document.activeElement && document.activeElement.tagName === 'BUTTON' && e.code === 'Enter') return; e.preventDefault(); I.onChat(); return; }
    if (e.code === 'KeyE' && !e.repeat) I.onAction();
    if ((e.code === 'KeyC' || e.code === 'KeyV') && !e.repeat && I.onCam) I.onCam();
    if (/^(Arrow|Space)/.test(e.code) && document.activeElement.tagName !== 'BUTTON') e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  const reset = () => { keys.clear(); stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; touches.clear(); };
  addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
  // orbit drag, pinch and wheel on the canvas
  const touches = new Map(); let pinch = 0;
  const gap = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  canvas.addEventListener('pointerdown', (e) => { if (document.activeElement) document.activeElement.blur(); touches.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } if (touches.size === 2) pinch = gap(); });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId); if (!t) return;
    if (touches.size === 1) { I.dx += e.clientX - t[0]; I.dy += e.clientY - t[1]; I.dragged = 1.6; }
    t[0] = e.clientX; t[1] = e.clientY;
    if (touches.size === 2) { const d = gap(); I.zoom += (pinch - d) * 0.012; pinch = d; I.dragged = 1.6; }
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, (e) => touches.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); I.zoom += clamp(e.deltaY, -80, 80) * 0.006; }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // virtual joystick
  const base = $('stick'), knob = $('knob'), stick = { id: null, x: 0, y: 0 };
  const move = (e) => { const r = base.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72), l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; knob.style.transform = `translate(${stick.x * R * 0.55}px,${stick.y * R * 0.55}px)`; };
  base.addEventListener('pointerdown', (e) => { stick.id = e.pointerId; try { base.setPointerCapture(e.pointerId); } catch { /* ignore */ } move(e); });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) move(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) base.addEventListener(n, (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; } });
  I.read = () => {
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    const sm = Math.hypot(stick.x, stick.y);
    if (sm > 0.14) { const a = Math.min(1, (sm - 0.14) / 0.86) / sm; x += stick.x * a; y -= stick.y * a; } // deadzone, then analog
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    I.x = x; I.y = y; I.run = k('ShiftLeft', 'ShiftRight') > 0 || Math.hypot(stick.x, stick.y) > 0.92;
  };
  return I;
}

// ---------------------------------------------------------------- collision
function pushOut(list, pos, r, y0, y1) {
  let hit = false;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (pos.x < c.minX - r || pos.x > c.maxX + r || pos.z < c.minZ - r || pos.z > c.maxZ + r) continue;
    if (c.maxY !== undefined && (c.maxY < y0 || (c.minY || 0) > y1)) continue;
    const nx = clamp(pos.x, c.minX, c.maxX), nz = clamp(pos.z, c.minZ, c.maxZ), dx = pos.x - nx, dz = pos.z - nz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    hit = true;
    if (d > 1e-5) { pos.x = nx + dx / d * r; pos.z = nz + dz / d * r; continue; }
    const a = pos.x - c.minX, b = c.maxX - pos.x, e = pos.z - c.minZ, f = c.maxZ - pos.z, m = Math.min(a, b, e, f);
    if (m === a) pos.x = c.minX - r; else if (m === b) pos.x = c.maxX + r; else if (m === e) pos.z = c.minZ - r; else pos.z = c.maxZ + r;
  }
  return hit;
}
function groundAt(area, x, z, y) {
  let h = area.height(x, z);
  for (const s of area.surfaces) if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) { const v = s.f ? s.f(x, z) : s.y; if (v <= y + 0.55 && v > h) h = v; }
  return h;
}

const REACT = { // type: [English, Japanese, gesture]
  order: ['Thank you for waiting. Here you go!', 'お待たせしました、どうぞ！', 'reach'], pastry: ['One sakura roll, please.', '桜ロールをひとつください。', 'reach'], read: ["Today's pick: coffee and a sakura roll.", '本日のおすすめは珈琲と桜ロールです。', ''],
  vending: ['Clunk. A warm can of milk tea.', 'ガコン。あたたかいミルクティー。', 'reach'], look: ['A quiet moment to take it in.', 'しばらく眺めていよう。', ''], mailbox: ['A postcard with cherry blossoms on it.', '桜の絵はがきが届いています。', 'reach'],
  feed: ['The koi drift over to say hello.', '鯉が寄ってきました。', 'reach'], photo: ['Smile! That one is a keeper.', 'はい、チーズ！', 'wave'], hanami: ['Petals everywhere. Spring is here.', '花びらが舞っています。', ''], watch: ['A train passes about every 45 seconds.', '電車はおよそ45秒ごとに通ります。', 'wave'],
  enter: ['No answer. Perhaps they are out for a walk.', '留守のようです。', 'bow'], shoes: ['Indoor shoes on. Much better.', '上履きにはきかえました。', 'bow'], blackboard: ['You leave a small flower in the corner.', '黒板のすみに花を描きました。', 'reach'], sleep: ['The futon smells of sunshine.', 'お日さまの匂いの布団です。', ''], tea: ['Hot green tea. Careful, it steams.', 'あつあつの緑茶です。', 'reach'], cook: ['Miso soup is on its way.', 'お味噌汁を作っています。', 'reach']
};

// ---------------------------------------------------------------- engine
export function createEngine(THREE, o) {
  const { scene, camera, canvas, world, governor, settings } = o;
  const input = createInput(canvas), V = () => new THREE.Vector3();
  const P = { pos: V(), yaw: 0, speed: 0, mode: 'title', seat: null, car: null, name: 'You', variant: 'female', body: null };
  const cam = { yaw: -PI / 2, pitch: 0.24, pitchLook: 0, lookOff: 0, fov: 68, dist: 4.4, want: 4.4, target: V(), cur: 4.4, mode: 'fpp' }; // FPP default, per player request
  let area = null, near = null, nearKey = '', busy = false, place = '', bubble = 0, clock = '', lap = null;
  const tmp = V(), prev = V(), dir = V(), old = V();

  // ---------- HUD ----------
  let toastT = 0;
  const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  function toast(en, ja, sec = 4) { text('toast-en', en); text('toast-ja', ja || ''); $('toast').classList.add('on'); toastT = sec; }
  function say(msg) {
    const li = document.createElement('li'), b = document.createElement('b'); b.textContent = P.name; li.append(b, document.createTextNode(msg)); const L = $('log'); L.append(li); while (L.children.length > 40) L.firstChild.remove(); L.scrollTop = L.scrollHeight;
    text('bubble-text', msg); bubble = 3 + Math.min(5, msg.length * 0.06);
  }
  $('chat').addEventListener('submit', (e) => { e.preventDefault(); const f = $('chat-in'), v = f.value.trim(); if (v) say(v.slice(0, 120)); f.value = ''; f.blur(); });
  $('chat-in').addEventListener('keydown', (e) => { if (e.key === 'Escape') e.target.blur(); });
  const openChat = (v) => { $('chatbox').classList.toggle('open', v); $('btn-chat').setAttribute('aria-expanded', String($('chatbox').classList.contains('open'))); };
  input.onChat = () => { openChat(true); $('chat-in').focus(); };
  $('btn-chat').addEventListener('click', () => { const v = !$('chatbox').classList.contains('open'); openChat(v); if (v) $('chat-in').focus(); });
  $('act').addEventListener('click', () => interact());
  for (const n of ['wave', 'bow']) $('btn-' + n).addEventListener('click', () => { if (P.mode === 'walk' || P.mode === 'sit') P.body.play(n); });
  input.onAction = () => interact();
  function setCamMode(m) {
    cam.mode = m; cam.lookOff = 0;
    if (m === 'fpp') { cam.pitchLook = clamp(-cam.pitch * 0.6, -0.5, 0.5); }
    const b = $('btn-cam'); if (b) { b.textContent = m === 'fpp' ? 'View: FPP' : 'View: TPP'; b.setAttribute('aria-pressed', String(m === 'fpp')); }
    snap = true;
  }
  input.onCam = () => { if (P.mode !== 'title') setCamMode(cam.mode === 'fpp' ? 'tpp' : 'fpp'); };
  { const b = $('btn-cam'); if (b) b.addEventListener('click', () => input.onCam()); }
  const fade = (fn) => { if (busy) return; busy = true; $('fade').classList.add('on'); governor.pause(3000); setTimeout(() => { fn(); setTimeout(() => { $('fade').classList.remove('on'); busy = false; }, 120); }, 260); };

  // ---------- avatar and placement ----------
  function setAvatar(variant) {
    if (P.body && P.variant === variant) return;
    if (P.body) { scene.remove(P.body.group); P.body.dispose(); }
    P.variant = variant; P.body = createCharacter(THREE, variant); P.body.group.position.copy(P.pos); P.body.group.rotation.y = P.yaw; scene.add(P.body.group);
  }
  function put(s) { P.pos.set(s.x, s.y || 0, s.z); P.pos.y = groundAt(area, s.x, s.z, s.y !== undefined ? s.y : 1); P.yaw = s.ry; P.speed = 0; cam.yaw = s.ry + PI; cam.pitch = 0.24; cam.pitchLook = 0; cam.lookOff = 0; cam.cur = cam.dist = cam.want; snap = true; near = null; }
  function enter(id, at) {
    const from = area ? area.id : ''; if (P.mode === 'drive') leaveCar(); if (P.mode !== 'title') P.mode = 'walk'; P.seat = null; area = world.setArea(id); cam.want = area.indoor ? 3.1 : 4.4;
    put(at || (area.exits && area.exits[from]) || area.spawn); place = ''; o.onArea(area);
  }
  let snap = true;
  const travel = (t) => { if (P.mode === 'ride') endRide(); fade(() => enter(t.area, t)); };

  // ---------- interactions ----------
  function pick() {
    if (P.mode === 'sit') return { key: 'stand', label: 'Stand up', labelJa: '立つ', stand: true };
    if (P.mode === 'ride') return { key: 'off', label: 'Get off here', labelJa: 'ここで降りる', off: true };
    if (P.mode === 'drive') return Math.abs(P.car.v) < 3 ? { key: 'out', label: 'Get out', labelJa: '車を降りる', out: true } : null;
    let best = null, bd = 1;
    for (const a of area.acts) {
      if (a.car !== undefined) { const c = world.race.cars[a.car].group; a.x = c.position.x + area.centre[0]; a.z = c.position.z + area.centre[1]; }
      const dy = Math.abs(a.y - P.pos.y - 0.8); if (dy > 1.8) continue;
      const d = Math.hypot(a.x - P.pos.x, a.z - P.pos.z) / (a.radius + 0.25); if (d < bd) { bd = d; best = a; }
    }
    for (const s of area.seats) { if (Math.abs(s.seatY - 0.45 - P.pos.y) > 0.9) continue; const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z) / 1.25 * (best ? 1.15 : 1); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function interact() {
    if (busy || !near || P.mode === 'title') return;
    const a = near;
    if (a.stand) return stand(); if (a.off) return endRide(); if (a.out) return leaveCar();
    if (a.seatY !== undefined) { P.seat = a; P.mode = 'sit'; P.speed = 0; cam.yaw = a.ry + PI; cam.pitchLook = 0; P.seatFloor = groundAt(area, a.x, a.z, P.pos.y); return; }
    if (a.type === 'drive') return enterCar(a.car);
    if (a.ride) { P.mode = 'ride'; P.body.group.visible = false; cam.want = 9; cam.yaw = world.bus.rotation.y + PI; cam.pitchLook = 0; toast('Enjoy the ride around town', '町をひとまわりします'); return; }
    if (a.go) return fade(() => enter(a.go));
    if (a.target) return fade(() => { put({ x: a.target.x, y: a.target.y, z: a.target.z, ry: P.yaw }); });
    if (a.id === 'hotel-entrance') { P.body.play('bow'); return toast('Welcome. Your room will be ready soon.', 'いらっしゃいませ。お部屋の準備中です。'); }
    const r = REACT[a.type] || REACT.look; if (r[2]) P.body.play(r[2]); P.yaw = Math.hypot(a.x - P.pos.x, a.z - P.pos.z) > 0.3 ? Math.atan2(a.x - P.pos.x, a.z - P.pos.z) : P.yaw; toast(r[0], r[1]);
  }
  const TRY = [[0, 0.62], [0.72, 0.1], [-0.72, 0.1], [0, 0.95], [0.9, 0.5], [-0.9, 0.5], [0, -0.75]];
  const freeSpot = (x, z, y, ry, k = 1) => { // first spot around a seat or vehicle that is not inside something
    const s = Math.sin(ry), c = Math.cos(ry);
    for (const t of TRY) { const a = t[0] * k, b = t[1] * k; tmp.set(x + a * c + b * s, y, z - a * s + b * c); const X = tmp.x, Z = tmp.z; if (!area.blocked(X, Z)) { pushOut(area.colliders, tmp, 0.27, y + 0.4, y + 1.6); if (Math.hypot(tmp.x - X, tmp.z - Z) < 0.22 && !area.blocked(tmp.x, tmp.z)) return tmp; } }
    return tmp.set(x, y, z);
  };
  function stand() { const s = P.seat, f = freeSpot(s.x, s.z, P.seatFloor, s.ry); P.pos.x = f.x; P.pos.z = f.z; P.pos.y = P.seatFloor; P.mode = 'walk'; P.seat = null; }
  function endRide() { const b = world.bus, f = freeSpot(b.position.x, b.position.z, b.position.y, b.rotation.y + PI / 2, 3); P.pos.copy(f); P.pos.y = groundAt(area, f.x, f.z, f.y + 1); if (area.blocked(f.x, f.z)) put(area.spawn); P.mode = 'walk'; P.body.group.visible = true; cam.want = 4.4; snap = true; }

  // ---------- kei car ----------
  function enterCar(i) {
    const c = world.race.cars[i]; P.car = { c, v: 0, yaw: c.group.rotation.y, steer: 0 }; P.mode = 'drive'; P.body.group.visible = false; cam.want = 7.2; cam.yaw = P.car.yaw + PI;
    lap = { next: 1, t: 0, on: false, n: 0, best: lap ? lap.best : 0 }; $('lap').hidden = false; toast('Follow the circuit past the gantry to set a lap', 'ゲートを通って一周しよう');
  }
  function leaveCar() {
    const k = P.car; k.c.setSpeed(0); k.c.setSteer(0); const f = freeSpot(P.pos.x, P.pos.z, 0, k.yaw + PI / 2, 2.2); P.pos.set(f.x, 0, f.z); P.yaw = k.yaw; P.car = null; P.mode = 'walk'; P.body.group.visible = true; cam.want = 4.4; $('lap').hidden = true;
  }
  const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  function drive(dt) {
    const k = P.car, off = area.offRoad(P.pos.x, P.pos.z), max = off ? 8 : 23, y = input.y;
    if (y > 0) k.v += y * 8.5 * dt * (k.v > max ? 0 : 1); else if (y < 0) k.v += y * (k.v > 0 ? 17 : 5) * dt;
    k.v -= k.v * (off ? 0.9 : 0.16) * dt; if (!y) k.v -= Math.sign(k.v) * Math.min(Math.abs(k.v), 1.6 * dt); k.v = clamp(k.v, -5, 24);
    k.steer += (-input.x * 0.52 / (1 + Math.abs(k.v) * 0.075) - k.steer) * damp(7, dt); k.yaw += k.v * Math.tan(k.steer) / 2.25 * dt;
    prev.copy(P.pos); P.pos.x += Math.sin(k.yaw) * k.v * dt; P.pos.z += Math.cos(k.yaw) * k.v * dt; P.pos.y = 0;
    const other = world.race.cars[world.race.cars[0] === k.c ? 1 : 0].group.position, ox = P.pos.x - other.x - area.centre[0], oz = P.pos.z - other.z - area.centre[1], od = Math.hypot(ox, oz);
    if (od < 2.2 && od > 0.01) { P.pos.x += ox / od * (2.2 - od); P.pos.z += oz / od * (2.2 - od); k.v *= 0.6; }
    if (pushOut(area.colliders, P.pos, 1, 0.3, 1.5)) k.v *= Math.pow(0.02, dt);
    if (area.blocked(P.pos.x, P.pos.z)) { P.pos.copy(prev); k.v *= -0.3; }
    k.c.group.position.set(P.pos.x - area.centre[0], 0.03, P.pos.z - area.centre[1]); k.c.group.rotation.y = k.yaw; k.c.setSpeed(k.v); k.c.setSteer(k.steer); P.yaw = k.yaw;
    const cp = world.race.checkpoints[lap.next % 8]; if (lap.on) lap.t += dt;
    if (Math.hypot(P.pos.x - cp.x, P.pos.z - cp.z) < cp.radius + 1.5) {
      if (lap.next % 8 === 0) { if (lap.on) { lap.n++; const best = !lap.best || lap.t < lap.best; if (best) lap.best = lap.t; toast(`Lap ${lap.n}: ${mmss(lap.t)}${best ? ' (best)' : ''}`, best ? 'ベストタイム！' : 'ラップ完了'); } lap.on = true; lap.t = 0; }
      lap.next = lap.next % 8 + 1;
    } else if (!lap.on && lap.next === 1) { const s = world.race.checkpoints[0]; if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < s.radius) lap.on = true; }
    text('lap-time', mmss(lap.t)); text('lap-speed', `${Math.round(Math.abs(k.v) * 3.6)} km/h`); text('lap-best', lap.best ? `Best ${mmss(lap.best)}` : 'No lap yet');
  }

  // ---------- walking ----------
  function walk(dt) {
    const l = Math.hypot(input.x, input.y), want = busy ? 0 : l * (input.run ? 5.6 : 2.6);
    P.speed += (want - P.speed) * damp(want > P.speed ? 16 : 20, dt); if (P.speed < 0.02) P.speed = 0;
    if (l > 0) { const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); dir.set(-s * input.y + c * input.x, 0, -c * input.y - s * input.x).normalize(); const d = wrap(Math.atan2(dir.x, dir.z) - P.yaw); P.yaw += d * damp(18, dt); }
    prev.copy(P.pos); const q = P.pos, st = P.speed * dt, sx = (l > 0 ? dir.x : Math.sin(P.yaw)) * st, sz = (l > 0 ? dir.z : Math.cos(P.yaw)) * st; // move where the stick points now; body yaw catches up visually (no slide)
    const can = (x, z) => !area.blocked(x, z) && groundAt(area, x, z, q.y) - q.y < 0.6;
    if (can(q.x + sx, q.z + sz)) { q.x += sx; q.z += sz; } else if (can(q.x + sx, q.z)) q.x += sx; else if (can(q.x, q.z + sz)) q.z += sz;
    pushOut(area.colliders, q, 0.27, q.y + 0.38, q.y + 1.6);
    if (area.blocked(q.x, q.z)) { q.x = prev.x; q.z = prev.z; }
    const g = groundAt(area, q.x, q.z, q.y); q.y += (g - q.y) * damp(g > q.y ? 16 : 12, dt);
    const real = Math.hypot(q.x - prev.x, q.z - prev.z) / Math.max(dt, 1e-3); if (real < P.speed * 0.5) P.speed = Math.max(real, P.speed * 0.5);
  }

  // ---------- camera ----------
  const hitT = (c, a, b, pad) => { // entry fraction of segment a-b into a padded box, or 1
    let t0 = 0, t1 = 1; const y0 = c.minY || 0, y1 = c.maxY === undefined ? 3 : c.maxY;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? a.x : i === 1 ? a.y : a.z, d = (i === 0 ? b.x : i === 1 ? b.y : b.z) - p, lo = (i === 0 ? c.minX : i === 1 ? y0 : c.minZ) - pad, hi = (i === 0 ? c.maxX : i === 1 ? y1 : c.maxZ) + pad;
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return 1; continue; }
      const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 > t1) return 1;
    }
    return t0 > 0 ? t0 : 1;
  };
  // first-person: eye at head height, subtle bob, drag look, pinch/wheel = FOV
  function followFPP(dt) {
    const driving = P.mode === 'drive' || P.mode === 'ride';
    cam.yaw -= input.dx * 0.0046;
    cam.pitchLook = clamp(cam.pitchLook - input.dy * 0.0042, -1.25, 1.25);
    cam.fov = clamp(cam.fov + input.zoom * 26, 42, 78);
    input.dx = input.dy = input.zoom = 0;
    if (Math.abs(camera.fov - cam.fov) > 0.05) { camera.fov += (cam.fov - camera.fov) * damp(10, dt); camera.updateProjectionMatrix(); }
    let eyeY, baseYaw;
    if (P.mode === 'ride') { eyeY = P.pos.y + 1.95; baseYaw = world.bus.rotation.y; }
    else if (P.mode === 'drive') { eyeY = P.pos.y + 1.28; baseYaw = P.car.yaw; }
    else {
      const sitK = P.body.sitAmount;
      eyeY = P.pos.y + (P.body.height * 0.92) * (1 - sitK) + ((P.seat ? P.seat.seatY - P.seatFloor : 0.45) + 0.72) * sitK;
      baseYaw = null;
    }
    if (driving) { // look around from the seat, ease back to forward
      cam.lookOff = clamp(cam.lookOff - 0, -2.4, 2.4);
      if (!input.dragged) cam.lookOff += (0 - cam.lookOff) * damp(0.8, dt);
      // drag already turned cam.yaw; convert to offset from vehicle heading
      cam.lookOff = wrap(cam.yaw + PI - baseYaw);
      if (!input.dragged) { cam.lookOff += (0 - cam.lookOff) * damp(0.8, dt); cam.yaw = baseYaw + cam.lookOff - PI; }
    }
    const bob = settings.motion && P.mode === 'walk' && P.speed > 0.4 ? Math.sin(P.body.phase * 2) * 0.028 * Math.min(1, P.speed / 2.2) : 0;
    const sway = settings.motion && P.mode === 'walk' && P.speed > 0.4 ? Math.cos(P.body.phase) * 0.014 * Math.min(1, P.speed / 2.2) : 0;
    const lookYaw = cam.yaw + PI, cp = Math.cos(cam.pitchLook);
    dir.set(Math.sin(lookYaw) * cp, Math.sin(cam.pitchLook), Math.cos(lookYaw) * cp);
    tmp.set(P.pos.x + Math.cos(lookYaw) * sway, eyeY + bob, P.pos.z - Math.sin(lookYaw) * sway);
    if (snap) camera.position.copy(tmp); else camera.position.lerp(tmp, damp(30, dt));
    camera.lookAt(camera.position.x + dir.x, camera.position.y + dir.y, camera.position.z + dir.z);
    cam.target.copy(camera.position); snap = false;
    P.body.group.visible = false; // own body hidden in FPP
  }
  function follow(dt) {
    input.dragged = Math.max(0, input.dragged - dt);
    if (cam.mode === 'fpp') return followFPP(dt);
    cam.yaw -= input.dx * 0.0052; cam.pitch = clamp(cam.pitch + input.dy * 0.0042, -0.28, 1.25); cam.want = clamp(cam.want + input.zoom, 1.5, P.mode === 'ride' ? 16 : P.mode === 'drive' ? 12 : area.indoor ? 5 : 9);
    input.dx = input.dy = input.zoom = 0; cam.dist += (cam.want - cam.dist) * damp(8, dt);
    if (Math.abs(camera.fov - 55) > 0.05) { camera.fov += (55 - camera.fov) * damp(8, dt); camera.updateProjectionMatrix(); }
    const driving = P.mode === 'drive' || P.mode === 'ride';
    if (!input.dragged) { // ease behind the player, never while they walk towards the camera
      const yaw = P.mode === 'ride' ? world.bus.rotation.y : P.yaw, d = wrap(yaw + PI - cam.yaw);
      if (driving && (P.mode === 'ride' || Math.abs(P.car.v) > 1)) cam.yaw += d * damp(2.6, dt); else if (P.mode === 'walk' && P.speed > 0.5 && Math.abs(d) < 2.3) cam.yaw += d * damp(0.75, dt);
    }
    const bob = settings.motion && P.mode === 'walk' && P.speed > 2.6 ? Math.sin(P.body.phase * 2) * 0.018 : 0, h = P.mode === 'ride' ? 2.2 : P.mode === 'drive' ? 1.25 : P.body.height * (0.83 - 0.24 * P.body.sitAmount);
    tmp.set(P.pos.x, P.pos.y + h + bob, P.pos.z); if (snap) cam.target.copy(tmp); else cam.target.lerp(tmp, damp(driving ? 20 : 20, dt));
    const cp = Math.cos(cam.pitch); dir.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp); old.copy(cam.target).addScaledVector(dir, cam.dist);
    let t = 1; for (const c of area.colliders) if (c.wall || c.kind === 'wall') t = Math.min(t, hitT(c, cam.target, old, 0.16));
    let d = Math.max(0.35, cam.dist * t), top = 1e9; const r = area.room;
    if (r) { top = (P.pos.y > 2 ? r.H * 2 : r.H) - 0.34; const lim = (v, k, lo, hi) => { if (k > 1e-4) d = Math.min(d, Math.max(0.3, (hi - v) / k)); else if (k < -1e-4) d = Math.min(d, Math.max(0.3, (lo - v) / k)); }; lim(cam.target.x, dir.x, r.minX, r.maxX); lim(cam.target.z, dir.z, r.minZ, r.maxZ); }
    else if (area.ceilings) for (const c of area.ceilings) if (P.pos.x > c.minX && P.pos.x < c.maxX && P.pos.z > c.minZ && P.pos.z < c.maxZ) top = c.maxY;
    cam.cur = d < cam.cur ? d : cam.cur + (d - cam.cur) * damp(5, dt); if (snap) cam.cur = d;
    camera.position.copy(cam.target).addScaledVector(dir, cam.cur);
    const floor = groundAt(area, camera.position.x, camera.position.z, P.pos.y) + 0.28; camera.position.y = clamp(camera.position.y, Math.max(floor, -0.9), Math.max(top, floor + 0.1));
    camera.lookAt(cam.target); snap = false;
    if (P.mode === 'walk' || P.mode === 'sit') P.body.group.visible = camera.position.distanceTo(cam.target) > 0.62;
  }
  let titleT = 0;
  function title(dt) { // arrival shot: the chosen avatar stands by the red bridge, beside the sign
    if (settings.motion) titleT += dt; const wide = innerWidth > 760, a = -0.95 + Math.sin(titleT * 0.16) * 0.1, d = wide ? 3.5 : 3.9;
    P.yaw = -0.72; camera.position.set(P.pos.x + Math.sin(a) * d, P.pos.y + 1.35, P.pos.z + Math.cos(a) * d);
    const k = wide ? 0.78 : 0, s = Math.sin(a), c = Math.cos(a); camera.lookAt(P.pos.x - c * k, P.pos.y + (wide ? 1.05 : 0.5), P.pos.z + s * k);
  }

  // ---------- labels above the avatar ----------
  function labels(dt) {
    const show = P.mode !== 'title' && cam.mode !== 'fpp'; const el = $('tag'); el.hidden = !show; if (!show) return;
    bubble = Math.max(0, bubble - dt); $('bubble').classList.toggle('on', bubble > 0);
    tmp.set(P.pos.x, P.pos.y + (P.mode === 'ride' ? 3.5 : P.mode === 'drive' ? 2.1 : P.body.height * (1 - 0.24 * P.body.sitAmount) + 0.14), P.pos.z).project(camera);
    el.style.transform = `translate(-50%,-100%) translate(${((tmp.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - tmp.y) / 2 * innerHeight).toFixed(1)}px)`; el.style.visibility = tmp.z < 1 && Math.abs(tmp.x) < 1.1 ? 'visible' : 'hidden';
  }

  let hudT = 0;
  const pose = { speed: 0, sit: false, seiza: false, seatY: 0.45 };
  function update(dt) {
    input.read(); if (P.mode === 'title' || busy) input.x = input.y = 0;
    if (P.mode === 'walk') walk(dt);
    else if (P.mode === 'drive') drive(dt);
    else if (P.mode === 'ride') { P.pos.copy(world.bus.position); P.yaw = world.bus.rotation.y; }
    else if (P.mode === 'sit') {
      const s = P.seat, k = damp(8, dt); P.pos.x += (s.x - P.pos.x) * k; P.pos.z += (s.z - P.pos.z) * k; P.pos.y += (P.seatFloor - P.pos.y) * k; P.yaw += wrap(s.ry - P.yaw) * k;
      if (Math.hypot(input.x, input.y) > 0.65) stand();
    }
    pose.speed = P.mode === 'walk' ? P.speed : 0; pose.sit = P.mode === 'sit'; if (pose.sit) { pose.seiza = P.seat.seiza; pose.seatY = P.seat.seatY - P.seatFloor; }
    P.body.update(dt, pose); P.body.group.position.copy(P.pos); P.body.group.rotation.y = P.yaw;
    if (P.mode === 'title') title(dt); else follow(dt);
    camera.updateMatrixWorld(); labels(dt);
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
    if ((hudT -= dt) > 0 || P.mode === 'title') return; hudT = 0.12;
    near = busy ? null : pick(); const key = near ? near.key || near.id : '';
    if (key !== nearKey) { nearKey = key; $('act').classList.toggle('on', !!near); $('act').disabled = !near; if (near) { const sit = near.seatY !== undefined; text('act-en', sit ? 'Sit down' : near.label); text('act-ja', sit ? '座る' : near.labelJa || ''); } }
    const n = area.id === 'town' ? world.placeAt(P.pos.x, P.pos.z) : [area.labelJa, area.label]; if (n[1] !== place) { place = n[1]; text('place-ja', n[0]); text('place-en', n[1]); }
    const t = o.time(); const c = `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor(t % 1 * 6) * 10).padStart(2, '0')}`; if (c !== clock) { clock = c; text('clock', c); text('phase', o.phase()); }
  }
  function start(name, variant) { setAvatar(variant); P.name = name; text('tag-name', name); P.mode = 'walk'; input.enabled = true; put(area.spawn); document.body.classList.add('playing'); toast(`Welcome to town, ${name}`, `ようこそ、${name}さん`); }
  enter('town'); setAvatar('female');
  return { player: P, cam, input, update, start, setAvatar, travel, toast, enter, interact, setCamMode, get area() { return area; } };
}
