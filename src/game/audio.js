// Procedural sound with Web Audio: no audio files are downloaded.
// Engine + tyre/wind noise follow the car; ambience follows the place: waves on the coast,
// street murmur and scooters in towns, birds in oases and olive groves, wind in the desert.
import { vehicle } from './vehicleState.js';
import { isLand, govIndexAt } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { LANDMARKS } from '../three/landmarks.js';
import { traffic } from './traffic.js';
import { useGame } from '../store/useGame.js';
import { em } from './emergency.js';

let ctx = null, master, nodes = null, timer = null;

function noiseBuffer(type = 'white') {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else if (type === 'pink') { b0 = 0.97 * b0 + w * 0.15; d[i] = b0 + w * 0.05; }
    else d[i] = w;
  }
  return buf;
}
function loopNoise(type, filterType, freq, q = 0.8) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(type); src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f).connect(g).connect(master);
  src.start();
  return { src, f, g };
}

function tone(type, f, lp) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
  const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp;
  const g = ctx.createGain(); g.gain.value = 0;
  o.connect(fl).connect(g).connect(master); o.start();
  return { o, g };
}

// crash: low thump + crunch of metal + tinkling glass, scaled by severity
function crash(sev) {
  if (!ctx) return;
  const t = ctx.currentTime, k = sev === 'serious' ? 1 : sev === 'moderate' ? 0.75 : 0.5;
  const th = ctx.createOscillator(); th.type = 'sine'; th.frequency.setValueAtTime(120, t); th.frequency.exponentialRampToValueAtTime(35, t + 0.35);
  const tg = ctx.createGain(); tg.gain.setValueAtTime(0.5 * k, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  th.connect(tg).connect(master); th.start(t); th.stop(t + 0.5);
  const n = ctx.createBufferSource(); n.buffer = noiseBuffer('white');
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.7;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0.35 * k, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  n.connect(nf).connect(ng).connect(master); n.start(t); n.stop(t + 0.7);
  for (let i = 0; i < 9 * k; i++) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 3000 + Math.random() * 4000;
    const g = ctx.createGain(); const s0 = t + 0.08 + Math.random() * 0.5;
    g.gain.setValueAtTime(0.0001, s0); g.gain.linearRampToValueAtTime(0.05, s0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.15);
    o.connect(g).connect(master); o.start(s0); o.stop(s0 + 0.2);
  }
}

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0.6;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  // engine: two detuned oscillators through a low-pass
  const eF = ctx.createBiquadFilter(); eF.type = 'lowpass'; eF.frequency.value = 900; eF.Q.value = 2;
  const eG = ctx.createGain(); eG.gain.value = 0;
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
  const o2 = ctx.createOscillator(); o2.type = 'square';
  const o2g = ctx.createGain(); o2g.gain.value = 0.35;
  o1.connect(eF); o2.connect(o2g).connect(eF); eF.connect(eG).connect(master);
  o1.start(); o2.start();
  nodes = {
    engine: { o1, o2, f: eF, g: eG },
    road: loopNoise('pink', 'bandpass', 500, 0.6),
    wind: loopNoise('white', 'highpass', 1200, 0.5),
    sea: loopNoise('brown', 'lowpass', 500, 0.7),
    town: loopNoise('pink', 'bandpass', 700, 1.4),
    desert: loopNoise('brown', 'bandpass', 260, 0.6),
    sirenAmb: tone('sawtooth', 900, 2400),
    sirenPol: tone('square', 800, 2200),
    winch: tone('sawtooth', 70, 600),
    beeper: tone('sine', 1050, 4000),
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
let env = { sea: 0, town: 0, desert: 0, birds: 0 }, tick = 0, nextChirp = 0, nextScooter = 0;

function chirp(gain) {
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sine';
  const g = ctx.createGain();
  const f0 = 2600 + Math.random() * 1800;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * (0.7 + Math.random() * 0.6), t + 0.09);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.14);
}
function scooter(gain) {
  // a distant moped passing by (very Tunisian street sound)
  const t = ctx.currentTime, dur = 2.5;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
  const g = ctx.createGain();
  o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(110, t + dur * 0.5); o.frequency.linearRampToValueAtTime(80, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur);
}

function update() {
  if (!ctx || ctx.state !== 'running') return;
  const st = useGame.getState().settings;
  master.gain.setTargetAtTime(st.sound ? st.volume : 0, ctx.currentTime, 0.1);
  const n = nodes, now = ctx.currentTime;
  const k = Math.min(1, vehicle.kmh / 300);
  // engine pitch follows rpm within the gear, plus overall speed
  const base = 38 + vehicle.rpm * 95 + k * 40;
  n.engine.o1.frequency.setTargetAtTime(base, now, 0.05);
  n.engine.o2.frequency.setTargetAtTime(base * 0.5 + 1.5, now, 0.05);
  n.engine.f.frequency.setTargetAtTime(500 + vehicle.rpm * 1400 + (vehicle.boosting ? 900 : 0), now, 0.08);
  n.engine.g.gain.setTargetAtTime(0.05 + vehicle.rpm * 0.08 + (vehicle.boosting ? 0.05 : 0), now, 0.08);
  n.road.g.gain.setTargetAtTime(k * (vehicle.onRoad ? 0.12 : 0.3), now, 0.1);
  n.road.f.frequency.setTargetAtTime(vehicle.onRoad ? 450 : 260, now, 0.2);
  n.wind.g.gain.setTargetAtTime(k * k * 0.22, now, 0.1);

  // environment sampling (4×/s)
  if (++tick % 5 === 0) {
    let water = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      if (!isLand(vehicle.x + Math.cos(ang) * 140, vehicle.z + Math.sin(ang) * 140)) water++;
    }
    let town = 0;
    for (const l of LANDMARKS) {
      if (l.blds.length < 10) continue;
      const d = Math.hypot(l.x - vehicle.x, l.z - vehicle.z);
      if (d < 220) town = Math.max(town, 1 - d / 220);
    }
    const land = isLand(vehicle.x, vehicle.z);
    const biome = land ? GOVERNORATES[govIndexAt(vehicle.x, vehicle.z)].biome : 'coast';
    env.sea = lerp(env.sea, water / 8, 0.3);
    env.town = lerp(env.town, town, 0.3);
    env.desert = lerp(env.desert, biome === 'desert' ? 1 : 0, 0.2);
    env.birds = lerp(env.birds, biome === 'oasis' || biome === 'north' || (biome === 'coast' && town < 0.3) ? 1 : 0.3, 0.2);
  }
  // waves breathe slowly
  const swell = 0.6 + 0.4 * Math.sin(now * 0.7) * Math.sin(now * 0.23 + 1);
  n.sea.g.gain.setTargetAtTime(env.sea * 0.35 * swell, now, 0.3);
  n.town.g.gain.setTargetAtTime(env.town * 0.06 * (0.7 + 0.3 * Math.sin(now * 3.1) * Math.sin(now * 1.7)), now, 0.2);
  n.desert.g.gain.setTargetAtTime(env.desert * 0.16 * (0.6 + 0.4 * Math.sin(now * 0.4)), now, 0.4);
  const near = (type, pred) => {
    let best = Infinity;
    for (const u of em.units) if (u.type === type && pred(u)) best = Math.min(best, Math.hypot(u.x - vehicle.x, u.z - vehicle.z));
    return best;
  };
  const dA = near('ambulance', (u) => u.siren && (u.state === 'enroute' || u.state === 'leaving'));
  const dP = near('police', (u) => u.siren && u.state === 'enroute');
  n.sirenAmb.o.frequency.setTargetAtTime(1000 + 380 * Math.sin(now * 2.4), now, 0.02);
  n.sirenAmb.g.gain.setTargetAtTime(dA < 600 ? 0.055 * (1 - dA / 600) : 0, now, 0.1);
  n.sirenPol.o.frequency.setTargetAtTime(Math.sin(now * 9) > 0 ? 950 : 720, now, 0.01);
  n.sirenPol.g.gain.setTargetAtTime(dP < 600 ? 0.035 * (1 - dP / 600) : 0, now, 0.1);
  const winching = near('tow', (u) => u.phase === 'winch');
  const bedMoving = near('tow', (u) => u.phase === 'tilt' || u.phase === 'level' || u.state === 'unload');
  n.winch.g.gain.setTargetAtTime(winching < 120 ? 0.05 : 0, now, 0.1);
  n.winch.o.frequency.setTargetAtTime(65 + Math.sin(now * 30) * 4, now, 0.02);
  n.beeper.g.gain.setTargetAtTime(bedMoving < 120 && Math.sin(now * 12) > 0.3 ? 0.03 : 0, now, 0.005);
  if (now > nextChirp) {
    nextChirp = now + 0.4 + Math.random() * 2.5;
    if (Math.random() < env.birds * 0.8) { chirp(0.03); if (Math.random() < 0.5) setTimeout(() => ctx && chirp(0.025), 140); }
  }
  if (now > nextScooter) {
    nextScooter = now + 4 + Math.random() * 8;
    if (env.town > 0.3 || traffic.some((t) => Math.hypot(t.x - vehicle.x, t.z - vehicle.z) < 80)) scooter(0.03 + env.town * 0.03);
  }
}

export function startAudio() {
  if (!ctx) { try { build(); } catch { return; } timer = setInterval(update, 50); }
  if (ctx.state === 'suspended') ctx.resume();
}

export function horn() {
  if (!ctx || !useGame.getState().settings.sound) return;
  const t = ctx.currentTime;
  [440, 554].forEach((f) => {
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.setValueAtTime(0.06, t + 0.38); g.gain.linearRampToValueAtTime(0.0001, t + 0.45);
    o.connect(fl).connect(g).connect(master); o.start(t); o.stop(t + 0.5);
  });
}

// road-control sounds: police whistle, toll beep, radar shutter, violation buzzer
function trafficSound(kind) {
  if (!ctx || !useGame.getState().settings.sound) return;
  const t = ctx.currentTime;
  const tone = (type, f0, f1, s, d, v) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t + s); if (f1) o.frequency.linearRampToValueAtTime(f1, t + s + d);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + s); g.gain.linearRampToValueAtTime(v, t + s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + s + d);
    o.connect(g).connect(master); o.start(t + s); o.stop(t + s + d + 0.05);
    return o;
  };
  if (kind === 'whistle') {
    // pea whistle: high tone with fast trill
    [0, 0.42].forEach((s, i) => {
      const o = tone('sine', 2900, 3050, s, i ? 0.7 : 0.3, 0.12);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 34; const lg = ctx.createGain(); lg.gain.value = 160;
      lfo.connect(lg).connect(o.frequency); lfo.start(t + s); lfo.stop(t + s + 0.8);
    });
  } else if (kind === 'toll') { tone('square', 1200, 0, 0, 0.12, 0.05); tone('square', 1600, 0, 0.16, 0.18, 0.05); }
  else if (kind === 'violation') { tone('sawtooth', 220, 180, 0, 0.35, 0.06); tone('sawtooth', 220, 180, 0.4, 0.35, 0.06); }
  else if (kind === 'radar') { tone('square', 3800, 2000, 0, 0.05, 0.05); }
  else if (kind === 'pump') { tone('square', 1760, 0, 0, 0.07, 0.04); tone('square', 1320, 0, 0.09, 0.07, 0.035); }
  else if (kind === 'flow' || kind === 'wash' || kind === 'air') {
    // filtered noise: fuel gurgle, water spray, compressed air
    const len = kind === 'flow' ? 0.4 : 0.6, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (kind === 'flow' ? 0.5 + 0.5 * Math.sin(i / 180) : 1);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = kind === 'air' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'flow' ? 420 : kind === 'wash' ? 1800 : 3200; f.Q.value = kind === 'flow' ? 2 : 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(kind === 'flow' ? 0.05 : 0.04, t + 0.05); g.gain.linearRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + len + 0.05);
  }
  else if (kind === 'sms') { tone('sine', 1318, 1318, 0.25, 0.11, 0.07); tone('sine', 1760, 1760, 0.38, 0.11, 0.07); tone('sine', 2093, 2093, 0.51, 0.18, 0.07); }
}

export function chime(kind = 'cp') {
  if (!ctx || !useGame.getState().settings.sound) return;
  const t = ctx.currentTime;
  const notes = kind === 'win' ? [523, 659, 784, 1047] : kind === 'fail' ? [392, 330, 262] : kind === 'unlock' ? [784, 1047, 1319] : [880, 1320];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = kind === 'fail' ? 'triangle' : 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); const s = t + i * 0.11;
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.09, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.45);
    o.connect(g).connect(master); o.start(s); o.stop(s + 0.5);
  });
}

// Browsers only allow audio after a gesture: start on the first key / tap.
export function installAudio() {
  const go = () => { if (useGame.getState().settings.sound) startAudio(); };
  window.addEventListener('carthago-crash', (e) => { if (useGame.getState().settings.sound) crash(e.detail?.severity); });
  window.addEventListener('carthago-traffic', (e) => { const d = e.detail || {}; if (d.kind === 'violation' && d.type === 'radar') trafficSound('radar'); trafficSound(d.kind); });
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
  // game events -> UI sounds
  let lastToast = 0, lastResult = null;
  useGame.subscribe((s) => {
    const t = s.toasts[s.toasts.length - 1];
    if (t && t.id !== lastToast) { lastToast = t.id; chime(t.kind === 'achievement' || t.kind === 'unlock' ? 'unlock' : 'cp'); }
    if (s.result && s.result !== lastResult) { lastResult = s.result; chime(s.result.success ? 'win' : 'fail'); }
    if (!s.result) lastResult = null;
  });
}
