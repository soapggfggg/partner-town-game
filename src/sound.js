// sound.js - procedural WebAudio ambience for the Partner town, no audio files.
// Wind with gusts, river by distance, daytime birds, night crickets,
// footsteps, train rumble + crossing bell, soft cafe murmur indoors.
// Starts only on a user gesture; mute toggle in the HUD.
export function createSound() {
  let ctx = null, master = null, muted = false, started = false;
  let windGain, windFilter, riverGain, trainGain, cafeGain, cricketGain;
  let gust = 0.5, gustT = 0, stepAcc = 0, bellT = 0, birdT = 2, clinkT = 6, lastHour = 16;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function noiseBuffer() {
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } // pinkish
    return buf;
  }
  function loopNoise(filterType, freq, q) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    return { gain: g, filter: f };
  }
  function start() {
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC(); started = true;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
    const wind = loopNoise('bandpass', 480, 0.55); windGain = wind.gain; windFilter = wind.filter;
    riverGain = loopNoise('lowpass', 900, 0.4).gain;
    trainGain = loopNoise('lowpass', 160, 0.7).gain;
    cafeGain = loopNoise('lowpass', 420, 0.5).gain;
    // crickets: high pulsed tone, gain follows night
    const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 4300;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 13;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.5;
    cricketGain = ctx.createGain(); cricketGain.gain.value = 0;
    const base = ctx.createGain(); base.gain.value = 0.5;
    lfo.connect(lfoGain); lfoGain.connect(cricketGain.gain);
    osc.connect(cricketGain); cricketGain.connect(master); osc.start(); lfo.start();
    if (ctx.state === 'suspended') ctx.resume();
  }
  function blip(freq0, freq1, dur, gain, type = 'sine') {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function thud(gain, freq) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, rnd(0, 1.5)); src.stop(t + 0.14);
  }
  const set = (param, v, tc = 0.4) => { if (param) param.setTargetAtTime(v, ctx.currentTime, tc); };

  // s: {x, z, indoor, hour, speed, mode, trainDist, crossing}
  function update(dt, s) {
    if (!started || !ctx) return;
    lastHour = s.hour;
    const day = s.hour > 6.2 && s.hour < 18.6, night = s.hour >= 19.6 || s.hour < 5.2;
    // wind gusts: slow random walk
    gustT -= dt; if (gustT <= 0) { gustT = rnd(1.6, 4.2); gust = rnd(0.25, 1); }
    const windLevel = s.indoor ? 0.012 : 0.05 + gust * 0.085;
    set(windGain.gain, windLevel, 0.9);
    set(windFilter.frequency, 340 + gust * 420, 0.9);
    // river: loudest on the bridge / banks (river runs along x=0)
    const riverD = Math.abs(s.x), river = s.indoor ? 0 : Math.max(0, 1 - riverD / 34);
    set(riverGain.gain, river * river * 0.16, 0.5);
    // train rumble by distance, crossing bell while barriers are down
    const td = s.trainDist === undefined ? 999 : s.trainDist;
    set(trainGain.gain, s.indoor ? 0 : Math.max(0, 1 - td / 150) ** 2 * 0.5, 0.3);
    if (s.crossing && !s.indoor && td < 130) { bellT -= dt; if (bellT <= 0) { bellT = 0.62; blip(1560, 1540, 0.34, 0.045 * Math.max(0.15, 1 - td / 130), 'triangle'); } }
    // cafe / indoor murmur + occasional cup clink
    set(cafeGain.gain, s.indoor ? 0.035 : 0, 0.8);
    if (s.indoor) { clinkT -= dt; if (clinkT <= 0) { clinkT = rnd(4, 11); blip(rnd(2100, 2900), rnd(1900, 2400), 0.16, 0.02, 'triangle'); } }
    // birds by day, crickets by night
    set(cricketGain.gain, night && !s.indoor ? 0.012 : 0, 1.2);
    if (day && !s.indoor) {
      birdT -= dt;
      if (birdT <= 0) {
        birdT = rnd(1.8, 6.5);
        const f = rnd(2400, 3900), n = 2 + (Math.random() * 3 | 0);
        for (let i = 0; i < n; i++) setTimeout(() => blip(f * rnd(0.95, 1.12), f * rnd(0.78, 0.92), 0.13, 0.028), i * 170);
      }
    }
    // footsteps while walking on foot
    if (s.mode === 'walk' && s.speed > 0.4) {
      stepAcc += s.speed * dt;
      const stride = s.speed > 3 ? 1.5 : 0.78;
      if (stepAcc > stride) { stepAcc = 0; thud(0.05 + Math.min(0.05, s.speed * 0.012), s.indoor ? 520 : 380); }
    } else stepAcc = 0.4;
  }
  return {
    start, update,
    toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.08); return muted; },
    get muted() { return muted; }, get started() { return started; },
  };
}
