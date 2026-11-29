// 3D road-control infrastructure: signals, crossings, signs, radars, autoroute median, toll plazas
// (toll plazas), police checkpoints and roadworks closures — all wired to trafficControl.js.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { JUNCTIONS, signal, CROSSINGS, crossingSignal, SPEED_SIGNS, RADARS, MEDIAN, TOLLS, CHECKPOINTS, CLOSURE_SITES, frame } from '../data/trafficNet.js';
import { ROADS } from '../data/roads.js';
import { isLand, govIndexAt } from '../data/geo.js';
import { tc, tickTraffic } from '../game/trafficControl.js';
import { traffic, peds } from '../game/traffic.js';
import { vehicle } from '../game/vehicleState.js';
import { em, useEm } from '../game/emergency.js';
import { useGame } from '../store/useGame.js';
import { PoliceCar, Crew } from './Emergency.jsx';
import RoadSignage from './RoadSignage.jsx';
import { PeopleBatch, archFromSeed } from './people.js';
import { GOVERNORATES } from '../data/governorates.js';
import { radarFlashAt } from '../game/fines.js';

// ---------------------------------------------------------------- textures
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const T = {};
function textures() {
  if (T.stop) return T;
  T.stop = tex(256, 256, (x, w) => {
    x.translate(w / 2, w / 2); x.fillStyle = '#fff'; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; x.lineTo(Math.cos(a) * 124, Math.sin(a) * 124); } x.fill();
    x.fillStyle = '#c4161c'; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; x.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); } x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "900 66px Manrope, sans-serif"; x.fillText('STOP', 0, -18);
    x.font = "700 46px 'Noto Kufi Arabic', sans-serif"; x.fillText('قف', 0, 44);
  });
  T.priority = tex(256, 256, (x, w) => {
    x.translate(w / 2, w / 2); x.rotate(Math.PI / 4);
    x.fillStyle = '#fff'; x.fillRect(-86, -86, 172, 172); x.fillStyle = '#f2c200'; x.fillRect(-64, -64, 128, 128);
  });
  T.speed = {};
  [30, 50, 90, 110].forEach((v) => {
    T.speed[v] = tex(256, 256, (x, w) => {
      x.fillStyle = '#c4161c'; x.beginPath(); x.arc(w / 2, w / 2, 124, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, w / 2, 96, 0, 7); x.fill();
      x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${v > 99 ? 86 : 104}px Manrope, sans-serif`; x.fillText(String(v), w / 2, w / 2 + 6);
    });
  });
  T.auto = {};
  ['A1', 'A3', 'A4'].forEach((a) => {
    T.auto[a] = tex(512, 256, (x, w, h) => {
      x.fillStyle = '#1446a0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = "900 70px Manrope, sans-serif"; x.fillText(a, 96, h / 2);
      x.font = "700 46px 'Noto Kufi Arabic', sans-serif"; x.fillText('الطريق السيارة', 320, 86);
      x.font = "800 40px Manrope, sans-serif"; x.fillText('MOTORWAY · 110', 320, 170);
    });
  });
  T.stripe = tex(256, 32, (x, w, h) => { for (let i = 0; i < w; i += 32) { x.fillStyle = (i / 32) % 2 ? '#d01818' : '#ffffff'; x.fillRect(i, 0, 32, h); } });
  T.board = (lines, bg, fg, border = '#fff', w = 768, h = 320) => tex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = border; x.lineWidth = 12; x.strokeRect(14, 14, w - 28, h - 28);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach(([txt, size, font, y]) => { x.font = `${font === 'ar' ? 700 : 900} ${size}px ${font === 'ar' ? "'Noto Kufi Arabic'" : "Manrope, 'Noto Kufi Arabic'"}, sans-serif`; x.fillText(txt, w / 2, y, w - 60); });
  });
  T.barree = T.board([['ROAD CLOSED', 92, 'en', 110], ['الطريق مقطوعة', 76, 'ar', 220]], '#ffffff', '#c4161c', '#c4161c');
  T.interdite = T.board([['NO ENTRY', 92, 'en', 110], ['ممنوع المرور', 76, 'ar', 220]], '#c4161c', '#ffffff');
  T.deviation = tex(768, 320, (x, w, h) => {
    x.fillStyle = '#f2c200'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 12; x.strokeRect(14, 14, w - 28, h - 28);
    x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 86px Manrope, sans-serif'; x.fillText('DETOUR', w * 0.42, 110);
    x.font = "700 70px 'Noto Kufi Arabic', sans-serif"; x.fillText('تحويل', w * 0.42, 220);
    x.beginPath(); x.moveTo(w - 200, 120); x.lineTo(w - 90, 120); x.lineTo(w - 90, 70); x.lineTo(w - 30, 160); x.lineTo(w - 90, 250); x.lineTo(w - 90, 200); x.lineTo(w - 200, 200); x.fill();
  });
  T.travaux = tex(256, 256, (x, w) => {
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w / 2, 10); x.lineTo(w - 10, w - 24); x.lineTo(10, w - 24); x.fill();
    x.strokeStyle = '#c4161c'; x.lineWidth = 22; x.lineJoin = 'round'; x.beginPath(); x.moveTo(w / 2, 26); x.lineTo(w - 26, w - 34); x.lineTo(26, w - 34); x.closePath(); x.stroke();
    // worker with shovel pictogram
    x.fillStyle = '#111'; x.beginPath(); x.arc(118, 104, 13, 0, 7); x.fill(); x.lineWidth = 12; x.strokeStyle = '#111';
    x.beginPath(); x.moveTo(118, 120); x.lineTo(110, 170); x.lineTo(92, 200); x.moveTo(110, 170); x.lineTo(134, 200); x.moveTo(116, 136); x.lineTo(150, 152); x.stroke();
    x.beginPath(); x.moveTo(150, 152); x.lineTo(176, 196); x.stroke(); x.fillRect(166, 192, 30, 10);
  });
  T.sensInterdit = tex(256, 256, (x, w) => { x.fillStyle = '#c4161c'; x.beginPath(); x.arc(w / 2, w / 2, 122, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillRect(40, 108, 176, 40); });
  T.controle = T.board([['POLICE CHECKPOINT', 70, 'en', 86], ['مراقبة أمنية', 70, 'ar', 172], ['SLOW DOWN · خفّف السرعة', 42, 'en', 252]], '#1446a0', '#ffffff');
  T.accident = T.board([['ACCIDENT · DETOUR', 64, 'en', 110], ['حادث · تحويل', 72, 'ar', 220]], '#f2c200', '#111', '#111');
  T.glow = tex(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,190,60,1)'); g.addColorStop(0.35, 'rgba(255,150,20,.45)'); g.addColorStop(1, 'rgba(255,120,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  T.zebra = tex(64, 64, (x) => { x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 64, 64); });
  return T;
}

// ---------------------------------------------------------------- instanced helpers
function useInstanced(geo, mat, n, cast = true) {
  return useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.count = n; m.castShadow = cast; m.receiveShadow = true;
    return m;
  }, []);
}
const D = new THREE.Object3D();
function place(m, i, x, y, z, ry = 0, s = [1, 1, 1], rx = 0) {
  D.position.set(x, y, z); D.rotation.set(rx, ry, 0); D.scale.set(...s); D.updateMatrix(); m.setMatrixAt(i, D.matrix);
}

// ---- signal heads at every signalised junction approach and pedestrian crossing
const HEADS = [];
JUNCTIONS.forEach((j) => { if (j.type !== 'lights') return; j.approaches.forEach((a) => HEADS.push({ x: a.x + a.nx * 8.6, z: a.z + a.nz * 8.6, h: a.h + Math.PI, get: (t) => signal(j, a.group, t) })); });
CROSSINGS.forEach((cw) => {
  HEADS.push({ x: cw.x - cw.fx * 7 + cw.nx * 8.6, z: cw.z - cw.fz * 7 + cw.nz * 8.6, h: cw.h + Math.PI, get: (t) => crossingSignal(cw, t) });
  HEADS.push({ x: cw.x + cw.fx * 7 - cw.nx * 8.6, z: cw.z + cw.fz * 7 - cw.nz * 8.6, h: cw.h, get: (t) => crossingSignal(cw, t) });
});
// nothing stands in the sea: drop roadside furniture whose spot is over water (coastal roads, causeways)
for (let i = HEADS.length - 1; i >= 0; i--) if (!isLand(HEADS[i].x, HEADS[i].z)) HEADS.splice(i, 1);
const onLand = (p) => isLand(p.x, p.z);
const LAMP = { red: [new THREE.Color('#ff1a1a').multiplyScalar(2.4), new THREE.Color('#3a0808')], amber: [new THREE.Color('#ffae00').multiplyScalar(2.4), new THREE.Color('#3a2a06')], green: [new THREE.Color('#1aff6a').multiplyScalar(2.2), new THREE.Color('#06321a')] };

function Signals() {
  const poles = useInstanced(new THREE.CylinderGeometry(0.12, 0.14, 4.8, 8).translate(0, 2.4, 0), new THREE.MeshStandardMaterial({ color: '#2b2d31', metalness: 0.6, roughness: 0.4 }), HEADS.length);
  const heads = useInstanced(new THREE.BoxGeometry(0.62, 1.9, 0.42).translate(0, 5.2, 0), new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.5 }), HEADS.length);
  const lamps = ['red', 'amber', 'green'].map((k, i) => {
    const m = useInstanced(new THREE.CircleGeometry(0.2, 18).translate(0, 5.8 - i * 0.6, 0.22), new THREE.MeshBasicMaterial({ toneMapped: false }), HEADS.length, false);
    useMemo(() => { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(HEADS.length * 3), 3); }, []);
    return m;
  });
  useMemo(() => {
    HEADS.forEach((hd, i) => { place(poles, i, hd.x, 0, hd.z, hd.h); place(heads, i, hd.x, 0, hd.z, hd.h); lamps.forEach((m) => place(m, i, hd.x, 0, hd.z, hd.h)); });
    [poles, heads, ...lamps].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
  }, []);
  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt; if (acc.current < 0.1) return; acc.current = 0;
    HEADS.forEach((hd, i) => {
      const s = hd.get(tc.t);
      ['red', 'amber', 'green'].forEach((k, li) => lamps[li].setColorAt(i, LAMP[k][s === k ? 0 : 1]));
    });
    lamps.forEach((m) => (m.instanceColor.needsUpdate = true));
  });
  return <group><primitive object={poles} /><primitive object={heads} />{lamps.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

// ---- road markings: stop lines and zebra crossings
function Markings() {
  const lines = [];
  JUNCTIONS.forEach((j) => j.approaches.forEach((a) => { if (j.type === 'lights' || a.stop) lines.push({ x: a.x + a.nx * 3.4, z: a.z + a.nz * 3.4, h: a.h, w: 6.6, d: 0.5 }); }));
  CROSSINGS.forEach((cw) => { for (let k = -6; k <= 6; k += 2) lines.push({ x: cw.x + cw.nx * k, z: cw.z + cw.nz * k, h: cw.h, w: 1.0, d: 5 }); });
  const m = useInstanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6 }), lines.length, false);
  useMemo(() => {
    lines.forEach((l, i) => { D.position.set(l.x, 0.085, l.z); D.rotation.set(0, l.h, 0); D.scale.set(l.w, 1, l.d); D.updateMatrix(); m.setMatrixAt(i, D.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, []);
  return <primitive object={m} />;
}

// ---- pedestrians crossing at the zebra when the car signal is red
const XPED = 4;
function CrossingPeds() {
  const batch = useMemo(() => new PeopleBatch(CROSSINGS.length * XPED), []);
  const list = useMemo(() => [], []);
  const arch = useMemo(() => CROSSINGS.map((cw, ci) => Array.from({ length: XPED }, (_, p) => archFromSeed(ci * 17 + p * 5, GOVERNORATES[govIndexAt(cw.x, cw.z)]?.biome))), []);
  useFrame(({ clock }) => {
    list.length = 0;
    CROSSINGS.forEach((cw, ci) => {
      const near = Math.abs(cw.x - vehicle.x) < 400 && Math.abs(cw.z - vehicle.z) < 400;
      if (!near) return;
      const c = (((tc.t + cw.offset) % 30) + 30) % 30;
      // pedestrians cross only on their green (the cars' red), and wait if a car is still on the zebra
      const carOn = Math.abs((vehicle.x - cw.x) * cw.fx + (vehicle.z - cw.z) * cw.fz) < 6 && Math.abs((vehicle.x - cw.x) * cw.nx + (vehicle.z - cw.z) * cw.nz) < 8;
      const crossing = c >= 23.4 && c < 29.6 && !carOn;
      for (let p = 0; p < XPED; p++) {
        const side = p % 2 ? 1 : -1, along = (p - 1.5) * 1.1;
        const u = crossing ? (c - 23.4) / 6.2 : 0;
        const lat = crossing ? side * (-9 + u * 18) : side * -9.6;
        const x = cw.x + cw.nx * lat + cw.fx * along, z = cw.z + cw.nz * lat + cw.fz * along;
        const h = Math.atan2(cw.nx * side, cw.nz * side);
        list.push({ x, z, h, arch: arch[ci][p], seed: ci * 10 + p, mode: crossing ? 'walk' : 'wait' });
        if (crossing) peds.push({ id: `xw:${cw.node}:${p}`, x, z, color: '#2b3a55' });
      }
    });
    batch.update(list, clock.elapsedTime);
  });
  return <primitive object={batch.group} />;
}

// ---- signs (STOP, priority, speed limits, autoroute) and speed cameras
const BACK_MAT = new THREE.MeshStandardMaterial({ color: '#8d9196', metalness: 0.6, roughness: 0.5 });
function Signs() {
  const X = textures();
  // STOP, priority and speed-limit signs are part of the network-wide plan (RoadSignage.jsx);
  // the autoroute identity boards stay here
  const groups = [];
  ['A1', 'A3', 'A4'].forEach((a) => groups.push([a, X.auto[a], SPEED_SIGNS.filter((s) => s.auto === a).map((s) => ({ x: s.x + s.nx * 10 + s.fx * 14, z: s.z + s.nz * 10 + s.fz * 14, h: s.h + Math.PI, wide: true })).filter(onLand), 1]));
  const all = groups.flatMap((g) => g[2]);
  const poles = useInstanced(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.7, roughness: 0.4 }), all.length);
  const radar = useInstanced(new THREE.BoxGeometry(0.7, 0.9, 0.8).translate(0, 3.6, 0), new THREE.MeshStandardMaterial({ color: '#d9d9d9', metalness: 0.4, roughness: 0.4 }), RADARS.length);
  const rpost = useInstanced(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 8).translate(0, 1.6, 0), new THREE.MeshStandardMaterial({ color: '#4a4d52' }), RADARS.length);
  const flash = useInstanced(new THREE.CircleGeometry(0.2, 12).translate(0, 3.7, 0.41), new THREE.MeshBasicMaterial({ toneMapped: false }), RADARS.length, false);
  useMemo(() => {
    all.forEach((s, i) => place(poles, i, s.x, 0, s.z, s.h, s.wide ? [1.6, 1.15, 1.6] : [1, 1, 1]));
    flash.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RADARS.length * 3), 3);
    RADARS.forEach((r, i) => { const x = r.x + r.nx * 9.2, z = r.z + r.nz * 9.2, y = isLand(x, z) ? 0 : -60; place(radar, i, x, y, z, r.h + Math.PI); place(rpost, i, x, y, z, r.h + Math.PI); place(flash, i, x, y, z, r.h + Math.PI); });
    [poles, radar, rpost, flash].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
  }, []);
  const panels = useMemo(() => groups.map(([k, map, list, sz]) => {
    const wide = k.startsWith('A');
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(wide ? 3.6 : sz, wide ? 1.8 : sz), new THREE.MeshStandardMaterial({ map, roughness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12 }), Math.max(1, list.length));
    m.count = list.length;
    list.forEach((s, i) => place(m, i, s.x, wide ? 3.6 : 3.1, s.z, s.h));
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    const back = new THREE.InstancedMesh(new THREE.PlaneGeometry(wide ? 3.6 : sz, wide ? 1.8 : sz).rotateY(Math.PI).translate(0, 0, -0.02), BACK_MAT, Math.max(1, list.length));
    back.count = list.length;
    list.forEach((s, i) => place(back, i, s.x, wide ? 3.6 : 3.1, s.z, s.h));
    back.instanceMatrix.needsUpdate = true; back.computeBoundingSphere();
    return [m, back];
  }).flat(), []);
  const off = useMemo(() => new THREE.Color('#202224'), []), on = useMemo(() => new THREE.Color('#ffffff').multiplyScalar(3), []);
  useFrame(() => { RADARS.forEach((r, i) => flash.setColorAt(i, radarFlashAt(r.id) < 0.3 ? on : off)); flash.instanceColor.needsUpdate = true; });
  return <group><primitive object={poles} /><primitive object={radar} /><primitive object={rpost} /><primitive object={flash} />{panels.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

// ---- autoroute median guardrail
function Median() {
  const posts = useInstanced(new THREE.BoxGeometry(0.18, 0.9, 0.18).translate(0, 0.45, 0), new THREE.MeshStandardMaterial({ color: '#8d9196', metalness: 0.7, roughness: 0.35 }), MEDIAN.length);
  const pairs = [];
  for (let i = 1; i < MEDIAN.length; i++) if (MEDIAN[i].ri === MEDIAN[i - 1].ri && Math.abs(MEDIAN[i].s - MEDIAN[i - 1].s) < 7) pairs.push([MEDIAN[i - 1], MEDIAN[i]]);
  const rails = useInstanced(new THREE.BoxGeometry(0.12, 0.32, 1).translate(0, 0.7, 0), new THREE.MeshStandardMaterial({ color: '#c9ced3', metalness: 0.85, roughness: 0.25 }), pairs.length);
  useMemo(() => {
    MEDIAN.forEach((p, i) => place(posts, i, p.x, 0, p.z, p.h));
    pairs.forEach(([a, b], i) => { const L = Math.hypot(b.x - a.x, b.z - a.z); place(rails, i, (a.x + b.x) / 2, 0, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), [1, 1, L]); });
    [posts, rails].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
  }, []);
  return <group><primitive object={posts} /><primitive object={rails} /></group>;
}

// ---------------------------------------------------------------- toll plaza
function Gate({ L, pivot, length, sign }) {
  const g = useRef();
  const X = textures();
  useFrame(() => { if (g.current) g.current.rotation.z = sign * L.open * 1.35; });
  return (
    <group position={pivot}>
      <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.5, 1.2, 0.5]} /><meshStandardMaterial color="#f2c200" /></mesh>
      <group ref={g} position={[0, 1.05, 0]}>
        <mesh position={[-sign * length / 2, 0, 0]} castShadow><boxGeometry args={[length, 0.14, 0.14]} /><meshStandardMaterial map={X.stripe} /></mesh>
      </group>
    </group>
  );
}
function TollPlaza({ toll }) {
  const X = textures();
  const priceTex = useMemo(() => tex(768, 420, (x, w, h) => {
    x.fillStyle = '#1446a0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24);
    x.fillStyle = '#fff'; x.textAlign = 'center';
    x.font = '900 58px Manrope, sans-serif'; x.fillText(toll.name.toUpperCase(), w / 2, 78, w - 40);
    x.font = "700 48px 'Noto Kufi Arabic', sans-serif"; x.fillText(toll.ar, w / 2, 146, w - 40);
    x.textAlign = 'left'; x.font = "700 38px Manrope, 'Noto Kufi Arabic', sans-serif";
    ['Class 1 · car  الصنف 1', 'Class 2 · van  الصنف 2', 'Class 3 · truck  الصنف 3'].forEach((l, i) => { x.fillText(l, 50, 220 + i * 62); x.textAlign = 'right'; x.fillText(`${toll.price[i]}.000 DT`, w - 50, 220 + i * 62); x.textAlign = 'left'; });
  }), []);
  const canopy = useMemo(() => tex(1024, 128, (x, w, h) => { x.fillStyle = '#1446a0'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 70px Manrope, sans-serif'; x.fillText(`TOLL · ${toll.auto}`, w * 0.3, h / 2); x.font = "700 64px 'Noto Kufi Arabic', sans-serif"; x.fillText('محطة الاستخلاص', w * 0.75, h / 2); }), []);
  // local frame: +z along a->b, local x = -(lateral to the right of a->b)
  return (
    <group position={[toll.x, 0, toll.z]} rotation-y={toll.h}>
      <mesh position={[0, 0.045, 0]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[30, 70]} /><meshStandardMaterial color="#45474c" roughness={0.85} /></mesh>
      {[0, -6.3, 6.3, -12.6, 12.6].map((lx) => (
        <group key={lx}>
          <mesh position={[lx, 0.16, 0]} castShadow receiveShadow><boxGeometry args={[1.5, 0.3, 16]} /><meshStandardMaterial color="#e9e2d2" /></mesh>
          {Math.abs(lx) === 6.3 || lx === 0 ? <group position={[lx, 0, 0]}>
            <mesh position={[0, 1.6, 0]} castShadow><boxGeometry args={[1.3, 2.8, 2.6]} /><meshStandardMaterial color="#f4f4f2" /></mesh>
            <mesh position={[0, 2.0, 0]}><boxGeometry args={[1.34, 1.0, 2.2]} /><meshStandardMaterial color="#5f8fb0" metalness={0.5} roughness={0.15} /></mesh>
            <mesh position={[0, 3.05, 0]}><boxGeometry args={[1.6, 0.2, 2.9]} /><meshStandardMaterial color="#1446a0" /></mesh>
          </group> : null}
          <mesh position={[lx, 3.4, 0]} castShadow><cylinderGeometry args={[0.28, 0.28, 6.6, 10]} /><meshStandardMaterial color="#c9ced3" metalness={0.6} /></mesh>
        </group>
      ))}
      <mesh position={[0, 6.9, 0]} castShadow><boxGeometry args={[28, 0.7, 12]} /><meshStandardMaterial color="#e9edf1" metalness={0.3} roughness={0.4} /></mesh>
      <mesh position={[0, 6.9, 6.02]}><planeGeometry args={[27, 0.68]} /><meshStandardMaterial map={canopy} emissiveMap={canopy} emissive="#ffffff" emissiveIntensity={0.3} /></mesh>
      <mesh position={[0, 6.9, -6.02]} rotation-y={Math.PI}><planeGeometry args={[27, 0.68]} /><meshStandardMaterial map={canopy} emissiveMap={canopy} emissive="#ffffff" emissiveIntensity={0.3} /></mesh>
      {/* price boards for both directions */}
      {[1, -1].map((d) => (
        <group key={d} position={[-d * 15.5, 0, -d * 55]} rotation-y={d > 0 ? Math.PI : 0}>
          {[-1.8, 1.8].map((o) => <mesh key={o} position={[o, 2.2, 0]}><cylinderGeometry args={[0.1, 0.1, 4.4, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>)}
          <group position={[0, 4.6, 0]}><mesh><planeGeometry args={[4.6, 2.5]} /><meshStandardMaterial map={priceTex} emissive="#ffffff" emissiveMap={priceTex} emissiveIntensity={0.15} /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[4.6, 2.5]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
        </group>
      ))}
      {/* automatic barriers: one per lane, after the booth */}
      {toll.lanes.map((L, i) => {
        const lx = -(L.dir * L.off);             // local x of the lane centre
        const islandX = -(L.dir * (L.li === 0 ? 6.3 : 12.6));
        return <Gate key={i} L={L} pivot={[islandX, 0, L.dir * 3]} length={5.4} sign={Math.sign(islandX - lx)} />;
      })}
      {/* lane signals above each lane: green when the barrier is open */}
      {toll.lanes.map((L, i) => <LaneSignal key={i} L={L} x={-(L.dir * L.off)} z={L.dir * -6.1} ry={L.dir > 0 ? Math.PI : 0} />)}
    </group>
  );
}
function LaneSignal({ L, x, z, ry }) {
  const m = useRef();
  useFrame(() => { if (m.current) m.current.color.set(L.open > 0.5 ? '#1aff6a' : '#ffae00').multiplyScalar(2); });
  return <mesh position={[x, 6.2, z]} rotation-y={ry}><circleGeometry args={[0.35, 20]} /><meshBasicMaterial ref={m} toneMapped={false} side={THREE.DoubleSide} /></mesh>;
}

// ---------------------------------------------------------------- police checkpoint
function Checkpoint({ cp }) {
  const X = textures();
  const arm = useRef();
  const blue = useRef();
  const officer = useMemo(() => ({ x: cp.x, z: cp.z, h: 0, mode: 'stand', visible: true, k: 2 }), []);
  const partner = useMemo(() => ({ x: cp.x - cp.fx * 2 + cp.nx * 10.4, z: cp.z - cp.fz * 2 + cp.nz * 10.4, h: cp.h + Math.PI, mode: 'stand', visible: true, k: 3 }), []);
  const car = useMemo(() => ({ x: cp.x + cp.fx * 5 + cp.nx * 11.5, z: cp.z + cp.fz * 5 + cp.nz * 11.5, h: cp.h + Math.PI, travelled: 0, crew: [] }), []);
  useFrame(() => {
    if (arm.current) arm.current.rotation.z = -cp.barrier * 1.3;
    if (blue.current) blue.current.color.set(Math.sin(em.time * 10) > 0 ? '#2a62ff' : '#0a1640').multiplyScalar(2);
    const o = tc.officer;
    if (o && o.gov === cp.gov) Object.assign(officer, o, { visible: true, k: 2 });
    else Object.assign(officer, { x: cp.x - cp.fx * 9 + cp.nx * 6.5, z: cp.z - cp.fz * 9 + cp.nz * 6.5, h: cp.h + Math.PI, mode: 'stand' });
  });
  const L = (lat, along) => [cp.x + cp.nx * lat + cp.fx * along, cp.z + cp.nz * lat + cp.fz * along];
  const cones = [];
  for (let k = 0; k < 8; k++) cones.push(L(7.8 - k * 0.15, -50 + k * 6));
  for (let k = 0; k < 6; k++) cones.push(L(0.25, -34 + k * 6));
  const stopBox = [[3.3, -7.5, 0.25, 9], [0.2, -7.5, 0.25, 9], [6.4, -7.5, 0.25, 9], [3.3, -12, 6.4, 0.25], [3.3, -3, 6.4, 0.25]];
  return (
    <group>
      <PoliceCar u={car} />
      <Crew c={officer} kind="police" />
      <Crew c={partner} kind="police" />
      {cones.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.45, 0]} castShadow><coneGeometry args={[0.28, 0.75, 12]} /><meshStandardMaterial color="#ff5a14" /></mesh>
          <mesh position={[0, 0.42, 0]}><cylinderGeometry args={[0.19, 0.22, 0.12, 12]} /><meshStandardMaterial color="#f4f4f4" /></mesh>
        </group>
      ))}
      {/* painted stopping box in the inbound lane */}
      {stopBox.map(([lat, along, w, d], i) => { const [x, z] = L(lat, along); return <mesh key={i} position={[x, 0.09, z]} rotation-y={cp.h} rotation-x={0}><boxGeometry args={[w, 0.01, d]} /><meshStandardMaterial color="#f2c200" /></mesh>; })}
      {/* barrier across the inbound lane, pivot on the right shoulder */}
      <group position={[...[L(7.8, 0)[0], 0, L(7.8, 0)[1]]]} rotation-y={cp.h}>
        <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.5, 1.2, 0.5]} /><meshStandardMaterial color="#e9e2d2" /></mesh>
        <mesh position={[0, 1.35, 0]}><sphereGeometry args={[0.2, 12, 10]} /><meshBasicMaterial ref={blue} toneMapped={false} /></mesh>
        <group ref={arm} position={[0, 1.05, 0]}>
          <mesh position={[3.7, 0, 0]} castShadow><boxGeometry args={[7.4, 0.16, 0.16]} /><meshStandardMaterial map={X.stripe} /></mesh>
        </group>
      </group>
      {/* STOP sign at the barrier, warning board 75 m before */}
      <group position={[L(9, -1)[0], 0, L(9, -1)[1]]} rotation-y={cp.h + Math.PI}>
        <mesh position={[0, 1.4, 0]}><cylinderGeometry args={[0.07, 0.07, 2.8, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>
        <group position={[0, 3.2, 0]}><mesh><planeGeometry args={[1.3, 1.3]} /><meshStandardMaterial map={X.stop}  /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[1.3, 1.3]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
      </group>
      <group position={[L(10, -75)[0], 0, L(10, -75)[1]]} rotation-y={cp.h + Math.PI}>
        {[-1.6, 1.6].map((o) => <mesh key={o} position={[o, 1.8, 0]}><cylinderGeometry args={[0.08, 0.08, 3.6, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>)}
        <group position={[0, 3.8, 0]}><mesh><planeGeometry args={[4.2, 1.75]} /><meshStandardMaterial map={X.controle} emissive="#ffffff" emissiveMap={X.controle} emissiveIntensity={0.2} /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[4.2, 1.75]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
      </group>
      {/* inspection shelter */}
      <group position={[L(12, -6)[0], 0, L(12, -6)[1]]} rotation-y={cp.h}>
        <mesh position={[0, 1.2, 0]} castShadow><boxGeometry args={[2.4, 2.4, 2.4]} /><meshStandardMaterial color="#f4f4f2" /></mesh>
        <mesh position={[0, 2.5, 0]}><boxGeometry args={[2.8, 0.2, 2.8]} /><meshStandardMaterial color="#1446a0" /></mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- roadworks closure
function ClosureEnd({ ri, s, dir }) {
  const X = textures();
  const lamps = useRef([]);
  const f = frame(ri, s, dir);
  const P = (lat, along) => [f.x + f.nx * lat + f.fx * along, f.z + f.nz * lat + f.fz * along];
  const halos = useRef([]);
  const night = useGame((s) => s.settings.timeOfDay === 'night' || s.settings.timeOfDay === 'dawn');
  useFrame(() => {
    // alternating flashers, brighter halo at night
    lamps.current.forEach((m, i) => { const on = Math.sin(em.time * 8 + i * Math.PI) > 0; if (m) m.color.set(on ? '#ffae00' : '#3a2a06').multiplyScalar(on ? 2.5 : 1); const h = halos.current[i]; if (h) h.material.opacity = on ? (night ? 1 : 0.55) : 0; });
  });
  const board = (map, lat, along, w = 3.6, hgt = 1.5, y = 2.6) => {
    const [x, z] = P(lat, along);
    return (
      <group position={[x, 0, z]} rotation-y={f.h + Math.PI}>
        {[-w / 2 + 0.3, w / 2 - 0.3].map((o) => <mesh key={o} position={[o, y / 2, 0]}><cylinderGeometry args={[0.07, 0.07, y, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>)}
        <group position={[0, y + hgt / 2 - 0.2, 0]}><mesh><planeGeometry args={[w, hgt]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.25} /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[w, hgt]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
      </group>
    );
  };
  return (
    <group>
      {/* full-width red-and-white barriers with flashing lamps */}
      {[-6, 0, 6].map((lat, i) => { const [x, z] = P(lat, 0); return (
        <group key={i} position={[x, 0, z]} rotation-y={f.h}>
          {[-2.4, 2.4].map((o) => <mesh key={o} position={[o, 0.6, 0]}><boxGeometry args={[0.15, 1.2, 0.5]} /><meshStandardMaterial color="#e9e2d2" /></mesh>)}
          <mesh position={[0, 0.95, 0]} castShadow><boxGeometry args={[5.6, 0.45, 0.12]} /><meshStandardMaterial map={X.stripe} /></mesh>
          <mesh position={[0, 0.45, 0]}><boxGeometry args={[5.6, 0.3, 0.12]} /><meshStandardMaterial map={X.stripe} /></mesh>
          <mesh position={[0, 1.42, 0]}><sphereGeometry args={[0.24, 12, 10]} /><meshBasicMaterial ref={(m) => (lamps.current[i] = m)} toneMapped={false} /></mesh>
          <sprite ref={(m) => (halos.current[i] = m)} position={[0, 1.42, 0]} scale={night ? 4.6 : 1.8}><spriteMaterial map={X.glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></sprite>
        </group>
      ); })}
      {board(X.barree, 0, -1.5, 3.2, 1.35, 1.6)}
      {board(X.interdite, 8.8, -14)}
      {(() => { const [x, z] = P(-8.8, -10); return (
        <group position={[x, 0, z]} rotation-y={f.h + Math.PI}>
          <mesh position={[0, 1.4, 0]}><cylinderGeometry args={[0.07, 0.07, 2.8, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>
          <group position={[0, 3.1, 0]}><mesh><planeGeometry args={[1.3, 1.3]} /><meshStandardMaterial map={X.sensInterdit}  /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[1.3, 1.3]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
        </group>
      ); })()}
      {board(X.deviation, 9, -42)}
      {(() => { const [x, z] = P(9, -110); return (
        <group position={[x, 0, z]} rotation-y={f.h + Math.PI}>
          <mesh position={[0, 1.4, 0]}><cylinderGeometry args={[0.07, 0.07, 2.8, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>
          <group position={[0, 3.1, 0]}><mesh><planeGeometry args={[1.5, 1.5]} /><meshStandardMaterial map={X.travaux} transparent  /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[1.5, 1.5]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
        </group>
      ); })()}
      {Array.from({ length: 9 }, (_, k) => { const [x, z] = P(7 - k * 0.9, -40 + k * 4.4); return <mesh key={k} position={[x, 0.45, z]}><coneGeometry args={[0.28, 0.75, 12]} /><meshStandardMaterial color="#ff5a14" /></mesh>; })}
    </group>
  );
}
function Works({ site }) {
  const mid = frame(site.ri, (site.s0 + site.s1) / 2, 1);
  const worker = useMemo(() => [{ x: mid.x + mid.nx * 3, z: mid.z + mid.nz * 3, h: 0, mode: 'kneel', visible: true, k: 1 }, { x: mid.x - mid.nx * 2 + mid.fx * 6, z: mid.z - mid.nz * 2 + mid.fz * 6, h: 1, mode: 'wave', visible: true, k: 2 }], []);
  return (
    <group>
      <group position={[mid.x + mid.nx * 1.5, 0, mid.z + mid.nz * 1.5]} rotation-y={mid.h}>
        {/* excavator */}
        <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[2.6, 1, 4.2]} /><meshStandardMaterial color="#2a2a2a" /></mesh>
        <mesh position={[0, 1.9, -0.4]} castShadow><boxGeometry args={[2.4, 1.8, 2.6]} /><meshStandardMaterial color="#f2c200" /></mesh>
        <mesh position={[0, 2.4, 2.0]} rotation-x={-0.7} castShadow><boxGeometry args={[0.4, 0.4, 3.6]} /><meshStandardMaterial color="#f2c200" /></mesh>
        <mesh position={[0, 1.6, 3.8]} rotation-x={0.6}><boxGeometry args={[0.35, 0.35, 2.2]} /><meshStandardMaterial color="#f2c200" /></mesh>
        <mesh position={[0, 0.5, 4.6]}><boxGeometry args={[1.1, 0.7, 0.8]} /><meshStandardMaterial color="#3a3a3a" /></mesh>
      </group>
      <mesh position={[mid.x - mid.nx * 3, 0, mid.z - mid.nz * 3]} scale={[3, 1.4, 2.4]}><sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#b89a6a" roughness={1} /></mesh>
      {worker.map((c, i) => <Crew key={i} c={c} kind="tow" />)}
    </group>
  );
}
function Closure({ site }) {
  return (
    <group>
      <ClosureEnd ri={site.ri} s={site.s0} dir={1} />
      <ClosureEnd ri={site.ri} s={site.s1} dir={-1} />
      <Works site={site} />
    </group>
  );
}
// accident: police-held section gets ACCIDENT · DETOUR boards in both directions
function AccidentSigns() {
  useEm((s) => s.version);
  const X = textures();
  return (
    <group>
      {em.hazards.filter((h) => h.control).map((h) => [1, -1].map((d) => {
        const fx = Math.sin(h.h) * d, fz = Math.cos(h.h) * d, nx = -fz, nz = fx;
        const x = h.x - fx * 46 + nx * 8.5, z = h.z - fz * 46 + nz * 8.5;
        return (
          <group key={`${h.inc}${d}`} position={[x, 0, z]} rotation-y={Math.atan2(fx, fz) + Math.PI}>
            {[-1.5, 1.5].map((o) => <mesh key={o} position={[o, 1.3, 0]}><cylinderGeometry args={[0.07, 0.07, 2.6, 6]} /><meshStandardMaterial color="#9aa0a6" /></mesh>)}
            <group position={[0, 3.2, 0]}><mesh><planeGeometry args={[3.6, 1.5]} /><meshStandardMaterial map={X.accident} emissive="#ffffff" emissiveMap={X.accident} emissiveIntensity={0.3} /></mesh><mesh rotation-y={Math.PI} position-z={-0.02}><planeGeometry args={[3.6, 1.5]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.5} /></mesh></group>
          </group>
        );
      }))}
    </group>
  );
}

// ---------------------------------------------------------------- root
export default function TrafficControl() {
  const [near, setNear] = useState({ tolls: [], cps: [], closures: [] });
  const acc = useRef(0);
  useFrame((_, dt) => {
    tickTraffic(Math.min(dt, 0.05));
    // physical blocking: closed toll gates, lowered checkpoint barriers, roadworks barriers
    const vx = vehicle.x, vz = vehicle.z, close = (x, z) => Math.abs(x - vx) < 90 && Math.abs(z - vz) < 90;
    for (const t of TOLLS) {
      if (!close(t.x, t.z)) continue;
      for (const L of t.lanes) if (L.open < 0.5 || L.openBy !== 'player' || L.openUntil < tc.t) for (const o of [-2, 0, 2]) traffic.push({ x: L.gate.x + L.nx * o, z: L.gate.z + L.nz * o, r: 1.1, fixed: true });
    }
    for (const cp of CHECKPOINTS) {
      if (!close(cp.x, cp.z) || (!cp.closed && cp.barrier > 0.5)) continue;
      for (let lat = 0.6; lat <= 7.4; lat += 1.7) traffic.push({ x: cp.x + cp.nx * lat, z: cp.z + cp.nz * lat, r: 1.0, fixed: true });
    }
    for (const i of tc.closures) {
      const c = CLOSURE_SITES[i];
      [[c.s0, 1], [c.s1, -1]].forEach(([s, d]) => {
        const f = frame(c.ri, s, d);
        if (!close(f.x, f.z)) return;
        for (let lat = -9; lat <= 9; lat += 1.8) traffic.push({ x: f.x + f.nx * lat, z: f.z + f.nz * lat, r: 1.0, fixed: true });
      });
    }
    // lazily mount heavy structures near the player
    acc.current += dt;
    if (acc.current > 0.8) {
      acc.current = 0;
      const d = (x, z) => Math.hypot(x - vx, z - vz);
      const next = {
        tolls: TOLLS.filter((t) => d(t.x, t.z) < 480).map((t) => t.id),
        cps: CHECKPOINTS.filter((c) => d(c.x, c.z) < 380).map((c) => c.gov),
        closures: tc.closures.filter((i) => { const c = CLOSURE_SITES[i]; const m = frame(c.ri, (c.s0 + c.s1) / 2, 1); return d(m.x, m.z) < 650; }),
      };
      if (JSON.stringify(next) !== JSON.stringify(near)) setNear(next);
    }
  });
  return (
    <group>
      <Signals />
      <Markings />
      <CrossingPeds />
      <Signs />
      <RoadSignage />
      <Median />
      {TOLLS.filter((t) => near.tolls.includes(t.id)).map((t) => <TollPlaza key={t.id} toll={t} />)}
      {CHECKPOINTS.filter((c) => near.cps.includes(c.gov)).map((c) => <Checkpoint key={c.gov} cp={c} />)}
      {near.closures.map((i) => <Closure key={i} site={CLOSURE_SITES[i]} />)}
      <AccidentSigns />
    </group>
  );
}
