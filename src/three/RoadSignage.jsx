// Renders the network-wide sign plan (src/data/roadSigns.js): regulatory, warning and information
// signs as instanced panels (shaped by alpha, grey metal backs, posts), the direction / distance boards
// near the player, and the roundabout islands with their give-way markings.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SIGNS, BOARDS } from '../data/roadSigns.js';
import { ROUNDABOUTS, JUNCTIONS, BUS_STOPS, BUS_ROUTES } from '../data/trafficNet.js';
import { subject, register } from '../game/onfoot.js';
import { useEffect } from 'react';
import { openModal } from '../game/venueState.js';
import { NAMES } from '../data/placeNames.js';
import { L } from '../i18n/core.js';
import { ride } from '../game/rides.js';

const AR = "'Noto Kufi Arabic', 'Segoe UI', sans-serif", EN = "Manrope, 'Segoe UI', sans-serif";
const RED = '#c4161c', BLUE = '#1452a8', YEL = '#f2c200';

// draw a sign on a transparent canvas; the alpha becomes the cut-out shape (front and metal back)
function make(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  draw(x, w, h);
  const a = document.createElement('canvas'); a.width = w; a.height = h;
  const ax = a.getContext('2d'), img = x.getImageData(0, 0, w, h), out = ax.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) { const v = img.data[i + 3]; out.data[i] = out.data[i + 1] = out.data[i + 2] = v; out.data[i + 3] = 255; }
  ax.putImageData(out, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const alpha = new THREE.CanvasTexture(a);
  return { map, alpha };
}
const circle = (x, cx, cy, r, fill) => { x.fillStyle = fill; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); };
const tri = (x, cx, cy, r, down, fill) => {
  x.fillStyle = fill; x.beginPath();
  for (let i = 0; i < 3; i++) { const a = (down ? Math.PI / 2 : -Math.PI / 2) + (i * 2 * Math.PI) / 3; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  x.closePath(); x.fill();
};
const warning = (x, w, draw) => { tri(x, w / 2, w / 2 + 14, 118, false, RED); tri(x, w / 2, w / 2 + 14, 92, false, '#fff'); x.save(); x.fillStyle = '#111'; x.strokeStyle = '#111'; draw(x); x.restore(); };
const plate = (x, w, y, ar, en, bg = '#fff', fg = '#111') => {
  x.fillStyle = bg; x.fillRect(14, y, w - 28, 96); x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(17, y + 3, w - 34, 90);
  x.fillStyle = fg; x.font = `700 34px ${AR}`; x.fillText(ar, w / 2, y + 30, w - 50); x.font = `900 26px ${EN}`; x.fillText(en, w / 2, y + 70, w - 50);
};
const walker = (x, cx, cy, s = 1) => {
  x.lineCap = 'round'; x.lineWidth = 10 * s;
  circle(x, cx + 4 * s, cy - 44 * s, 11 * s, x.fillStyle);
  x.beginPath(); x.moveTo(cx, cy - 30 * s); x.lineTo(cx - 4 * s, cy + 6 * s); x.lineTo(cx - 20 * s, cy + 38 * s); x.moveTo(cx - 4 * s, cy + 6 * s); x.lineTo(cx + 16 * s, cy + 38 * s);
  x.moveTo(cx, cy - 20 * s); x.lineTo(cx - 20 * s, cy - 2 * s); x.moveTo(cx, cy - 20 * s); x.lineTo(cx + 22 * s, cy - 8 * s); x.stroke();
};

// kind -> [panel width, panel height, texture]
function catalogue() {
  const K = {};
  [30, 50, 90, 110].forEach((v) => { K[`v${v}`] = [1.3, 1.3, make(256, 256, (x, w) => { circle(x, w / 2, w / 2, 124, RED); circle(x, w / 2, w / 2, 96, '#fff'); x.fillStyle = '#111'; x.font = `900 ${v > 99 ? 86 : 104}px ${EN}`; x.fillText(String(v), w / 2, w / 2 + 6); })]; });
  K.stop = [1.4, 1.4, make(256, 256, (x, w) => {
    x.translate(w / 2, w / 2); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; x.lineTo(Math.cos(a) * 124, Math.sin(a) * 124); } x.fill();
    x.fillStyle = RED; x.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; x.lineTo(Math.cos(a) * 112, Math.sin(a) * 112); } x.fill();
    x.fillStyle = '#fff'; x.font = `900 66px ${EN}`; x.fillText('STOP', 0, -18); x.font = `700 46px ${AR}`; x.fillText('قف', 0, 44);
  })];
  K.priority = [1.3, 1.3, make(256, 256, (x, w) => { x.translate(w / 2, w / 2); x.rotate(Math.PI / 4); x.fillStyle = '#fff'; x.fillRect(-86, -86, 172, 172); x.fillStyle = YEL; x.fillRect(-64, -64, 128, 128); })];
  K.giveway = [1.4, 1.86, make(256, 340, (x, w) => { tri(x, w / 2, 96, 124, true, RED); tri(x, w / 2, 96, 92, true, '#fff'); plate(x, w, 236, 'أعطِ الأولوية', 'GIVE WAY'); })];
  K.roundabout = [1.3, 1.3, make(256, 256, (x, w) => {
    circle(x, w / 2, w / 2, 124, BLUE); x.strokeStyle = '#fff'; x.lineWidth = 16; x.lineCap = 'round'; x.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) {
      const a0 = (i * 2 * Math.PI) / 3 + 0.35, a1 = a0 + 1.45;                       // anticlockwise ring
      x.beginPath(); x.arc(w / 2, w / 2, 62, -a0, -a1, true); x.stroke();
      const ax = w / 2 + Math.cos(-a1) * 62, ay = w / 2 + Math.sin(-a1) * 62, t = -a1 - Math.PI / 2;
      x.beginPath(); x.moveTo(ax + Math.cos(t) * 26, ay + Math.sin(t) * 26); x.lineTo(ax + Math.cos(t + 2.4) * 22, ay + Math.sin(t + 2.4) * 22); x.lineTo(ax + Math.cos(t - 2.4) * 22, ay + Math.sin(t - 2.4) * 22); x.fill();
    }
  })];
  K.lights = [1.5, 1.5, make(256, 256, (x, w) => warning(x, w, (c) => { c.fillStyle = '#111'; c.fillRect(w / 2 - 22, 92, 44, 116); circle(c, w / 2, 112, 13, RED); circle(c, w / 2, 150, 13, YEL); circle(c, w / 2, 188, 13, '#1aa34a'); }))];
  K.bendL = [1.5, 1.5, make(256, 256, (x, w) => warning(x, w, (c) => { c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2 + 6, 214); c.quadraticCurveTo(w / 2 + 10, 140, w / 2 - 30, 118); c.stroke(); c.beginPath(); c.moveTo(w / 2 - 52, 108); c.lineTo(w / 2 - 18, 96); c.lineTo(w / 2 - 22, 136); c.fill(); }))];
  K.bendR = [1.5, 1.5, make(256, 256, (x, w) => warning(x, w, (c) => { c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2 - 6, 214); c.quadraticCurveTo(w / 2 - 10, 140, w / 2 + 30, 118); c.stroke(); c.beginPath(); c.moveTo(w / 2 + 52, 108); c.lineTo(w / 2 + 18, 96); c.lineTo(w / 2 + 22, 136); c.fill(); }))];
  K.school = [1.5, 2.05, make(256, 350, (x, w) => {
    warning(x, w, (c) => { walker(c, w / 2 - 22, 176, 0.85); walker(c, w / 2 + 26, 184, 0.7); });
    plate(x, w, 248, 'مدرسة · خفّف السرعة', 'SCHOOL · SLOW DOWN');
  })];
  K.xwalk = [1.3, 1.3, make(256, 256, (x, w) => {
    x.fillStyle = BLUE; x.fillRect(8, 8, w - 16, w - 16); tri(x, w / 2, w / 2 + 12, 104, false, '#fff');
    x.fillStyle = '#111'; for (let i = 0; i < 4; i++) x.fillRect(w / 2 - 62 + i * 34, 196, 20, 12); x.strokeStyle = '#111'; walker(x, w / 2, 150, 0.9);
  })];
  K.radar = [1.5, 1.95, make(256, 332, (x, w) => {
    x.fillStyle = BLUE; x.fillRect(8, 8, w - 16, 216); x.fillStyle = '#fff';
    x.fillRect(w / 2 - 54, 78, 96, 70); circle(x, w / 2 - 6, 113, 24, BLUE); circle(x, w / 2 - 6, 113, 14, '#fff'); x.fillRect(w / 2 + 42, 96, 22, 34);
    x.fillRect(w / 2 - 10, 148, 12, 52);
    plate(x, w, 232, 'مراقبة السرعة بالرادار', 'SPEED CAMERA');
  })];
  K.oneway = [1.3, 1.75, make(256, 344, (x, w) => {
    x.fillStyle = BLUE; x.fillRect(8, 8, w - 16, 224); x.fillStyle = '#fff';
    x.fillRect(w / 2 - 18, 76, 36, 130); x.beginPath(); x.moveTo(w / 2, 26); x.lineTo(w / 2 - 52, 96); x.lineTo(w / 2 + 52, 96); x.fill();
    plate(x, w, 240, 'اتجاه واحد', 'ONE WAY');
  })];
  K.noentry = [1.3, 1.75, make(256, 344, (x, w) => { circle(x, w / 2, 118, 112, RED); x.fillStyle = '#fff'; x.fillRect(40, 98, w - 80, 40); plate(x, w, 240, 'ممنوع الدخول', 'NO ENTRY'); })];
  K.parking = [1.3, 1.75, make(256, 344, (x, w) => { x.fillStyle = BLUE; x.fillRect(8, 8, w - 16, 224); x.fillStyle = '#fff'; x.font = `900 170px ${EN}`; x.fillText('P', w / 2, 128); plate(x, w, 240, 'موقف سيارات', 'PARKING'); })];
  K.noparking = [1.3, 1.75, make(256, 344, (x, w) => {
    circle(x, w / 2, 118, 112, RED); circle(x, w / 2, 118, 86, BLUE); x.strokeStyle = RED; x.lineWidth = 24; x.beginPath(); x.moveTo(w / 2 - 60, 58); x.lineTo(w / 2 + 60, 178); x.stroke();
    plate(x, w, 240, 'ممنوع الوقوف', 'NO PARKING');
  })];
  return K;
}
let CAT = null;
const BACK_COL = '#8d9196';

function Pictograms() {
  const meshes = useMemo(() => {
    CAT ||= catalogue();
    const out = [];
    const all = [];
    Object.entries(CAT).forEach(([kind, [w, h, tx]]) => {
      const list = SIGNS.filter((s) => s.kind === kind);
      if (!list.length) return;
      const front = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tx.map, alphaTest: 0.5, roughness: 0.5, emissive: '#ffffff', emissiveMap: tx.map, emissiveIntensity: 0.14 }), list.length);
      const back = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(0, 0, -0.02), new THREE.MeshStandardMaterial({ color: BACK_COL, alphaMap: tx.alpha, alphaTest: 0.5, metalness: 0.6, roughness: 0.5 }), list.length);
      const d = new THREE.Object3D();
      list.forEach((s, i) => { d.position.set(s.x, 2.1 + h / 2, s.z); d.rotation.set(0, s.h, 0); d.updateMatrix(); front.setMatrixAt(i, d.matrix); back.setMatrixAt(i, d.matrix); all.push({ s, top: 2.1 + h - 0.1 }); });
      [front, back].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = true; });
      out.push(front, back);
    });
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.7, roughness: 0.4 }), Math.max(1, all.length));
    const d = new THREE.Object3D();
    all.forEach(({ s, top }, i) => { d.position.set(s.x, 0, s.z); d.rotation.set(0, s.h, 0); d.scale.set(1, top, 1); d.updateMatrix(); poles.setMatrixAt(i, d.matrix); });
    poles.instanceMatrix.needsUpdate = true; poles.computeBoundingSphere(); poles.castShadow = true;
    out.push(poles);
    return out;
  }, []);
  return <group>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

// ---- direction / distance boards: text, so each has its own texture; only the ones near you exist
function boardTexture(b) {
  const auto = b.kind === 'motorway', W = 768, H = 128 + b.lines.length * 112;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = auto ? BLUE : '#ffffff'; x.fillRect(0, 0, W, H);
  x.strokeStyle = auto ? '#fff' : '#111'; x.lineWidth = 10; x.strokeRect(10, 10, W - 20, H - 20);
  const fg = auto ? '#fff' : '#111';
  x.textBaseline = 'middle';
  if (auto) { x.fillStyle = '#fff'; x.fillRect(34, 30, 120, 62); x.fillStyle = BLUE; x.textAlign = 'center'; x.font = `900 46px ${EN}`; x.fillText(b.auto, 94, 62); }
  else { x.fillStyle = fg; x.fillRect(56, 50, 16, 38); x.beginPath(); x.moveTo(64, 26); x.lineTo(42, 56); x.lineTo(86, 56); x.fill(); }
  x.fillStyle = fg; x.textAlign = 'right'; x.font = `700 40px ${AR}`; x.fillText(auto ? 'الطريق السيارة' : 'اتجاه', W - 36, 62);
  b.lines.forEach((l, i) => {
    const y = 140 + i * 112;
    x.fillStyle = fg;
    x.textAlign = 'left'; x.font = `900 46px ${EN}`; x.fillText(l.en.toUpperCase(), 36, y - 2, 400);
    x.textAlign = 'right'; x.font = `700 44px ${AR}`; x.fillText(l.ar, W - 200, y - 4, 230);
    x.font = `900 44px ${EN}`; x.fillText(`${l.km.toFixed(1)} km`, W - 36, y + 40);
    x.font = `700 30px ${AR}`; x.textAlign = 'left'; x.fillText(`${l.km.toFixed(1)} كم`, 36, y + 42);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { t, aspect: H / W };
}
const BOARD_CACHE = new Map();
function Board({ b }) {
  const { t, aspect } = useMemo(() => { if (!BOARD_CACHE.has(b)) BOARD_CACHE.set(b, boardTexture(b)); return BOARD_CACHE.get(b); }, [b]);
  const w = 3.6, h = w * aspect, y = 2.4 + h / 2;
  return (
    <group position={[b.x, 0, b.z]} rotation-y={b.h}>
      {[-1.4, 1.4].map((o) => <mesh key={o} position={[o, (y + h / 2) / 2, 0]}><cylinderGeometry args={[0.08, 0.08, y + h / 2, 6]} /><meshStandardMaterial color="#9aa0a6" metalness={0.7} roughness={0.4} /></mesh>)}
      <mesh position={[0, y, 0]}><planeGeometry args={[w, h]} /><meshStandardMaterial map={t} emissive="#ffffff" emissiveMap={t} emissiveIntensity={0.16} /></mesh>
      <mesh position={[0, y, -0.03]} rotation-y={Math.PI}><planeGeometry args={[w, h]} /><meshStandardMaterial color={BACK_COL} metalness={0.6} roughness={0.5} /></mesh>
    </group>
  );
}
function Boards() {
  const [near, setNear] = useState([]);
  const acc = useRef(9), last = useRef('');
  useFrame((_, dt) => {
    acc.current += dt; if (acc.current < 0.8) return; acc.current = 0;
    const p = ride.active ? ride : subject();
    const ids = []; BOARDS.forEach((b, i) => { if (Math.abs(b.x - p.x) < 320 && Math.abs(b.z - p.z) < 320) ids.push(i); });
    const k = ids.join(); if (k !== last.current) { last.current = k; setNear(ids); }
  });
  return <group>{near.map((i) => <Board key={i} b={BOARDS[i]} />)}</group>;
}

// ---- roundabout islands: kerb, lawn, a palm and a jasmine bed; dashed give-way lines on each arm
function Roundabouts() {
  const dashes = useMemo(() => {
    const out = [];
    JUNCTIONS.forEach((j) => { if (j.type !== 'roundabout') return; j.approaches.forEach((a) => { for (let k = 0.6; k <= 6.6; k += 1.5) out.push({ x: a.x + a.fx * 8 + a.nx * k, z: a.z + a.fz * 8 + a.nz * k, h: a.h }); }); });
    return out;
  }, []);
  const dashMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.35).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f2f2ee', polygonOffset: true, polygonOffsetFactor: -6 }), Math.max(1, dashes.length));
    const d = new THREE.Object3D();
    dashes.forEach((p, i) => { d.position.set(p.x, 0.09, p.z); d.rotation.set(0, p.h + Math.PI / 2, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    return m;
  }, []);
  return (
    <group>
      <primitive object={dashMesh} />
      {ROUNDABOUTS.map((rb) => (
        <group key={rb.node} position={[rb.x, 0, rb.z]}>
          <mesh position={[0, 0.12, 0]} receiveShadow castShadow><cylinderGeometry args={[rb.r + 0.25, rb.r + 0.35, 0.24, 32]} /><meshStandardMaterial color="#e6e1d6" roughness={0.8} /></mesh>
          {Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * (rb.r + 0.3), 0.13, Math.sin(a) * (rb.r + 0.3)]} rotation-y={-a}><boxGeometry args={[0.2, 0.26, 0.9]} /><meshStandardMaterial color={i % 2 ? '#c4161c' : '#f4f4f2'} /></mesh>; })}
          <mesh position={[0, 0.26, 0]} receiveShadow><cylinderGeometry args={[rb.r, rb.r, 0.06, 32]} /><meshStandardMaterial color="#5f8a3a" roughness={1} /></mesh>
          <mesh position={[0, 2.2, 0]} castShadow><cylinderGeometry args={[0.16, 0.22, 4.2, 8]} /><meshStandardMaterial color="#8a6a4a" roughness={1} /></mesh>
          {Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 1.1, 4.1, Math.sin(a) * 1.1]} rotation={[Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]} castShadow><boxGeometry args={[0.35, 0.06, 2.4]} /><meshStandardMaterial color="#3f7a35" /></mesh>; })}
          {Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 1.7, 0.4, Math.sin(a) * 1.7]}><sphereGeometry args={[0.28, 8, 6]} /><meshStandardMaterial color={i % 2 ? '#f6f2e8' : '#4f7a3a'} /></mesh>; })}
        </group>
      ))}
    </group>
  );
}

// ---- roadside bus stops: shelter (glass back, roof, bench), BUS pole sign; you can catch the line here
function BusStops() {
  const meshes = useMemo(() => {
    const parts = [
      [new THREE.BoxGeometry(4.2, 0.1, 1.6).translate(0, 2.45, 0), '#2b3340'],                 // roof
      [new THREE.BoxGeometry(4.0, 2.0, 0.05).translate(0, 1.3, -0.7), '#9fc3d6', true],        // glass back
      [new THREE.BoxGeometry(3.4, 0.1, 0.45).translate(0, 0.48, -0.45), '#7a5a3a'],            // bench
      [new THREE.CylinderGeometry(0.06, 0.06, 2.45, 8).translate(-2.0, 1.22, -0.7), '#5a5f66'],
      [new THREE.CylinderGeometry(0.06, 0.06, 2.45, 8).translate(2.0, 1.22, -0.7), '#5a5f66'],
      [new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8).translate(2.6, 1.45, 0.6), '#5a5f66'],    // sign pole
      [new THREE.BoxGeometry(5.0, 0.16, 2.2).translate(0, 0.08, 0), '#cfcac0'],                 // kerb platform
    ];
    const sign = make(256, 256, (x, w) => { x.fillStyle = BLUE; x.fillRect(8, 8, w - 16, w - 16); x.fillStyle = '#fff'; x.font = `900 84px ${EN}`; x.fillText('BUS', w / 2, 90); x.font = `700 64px ${AR}`; x.fillText('حافلة', w / 2, 178); });
    const d = new THREE.Object3D();
    const out = parts.map(([g, c, glass]) => {
      const m = new THREE.InstancedMesh(g, glass ? new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.35, roughness: 0.05 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }), BUS_STOPS.length);
      BUS_STOPS.forEach((b, i) => { d.position.set(b.x + b.nx * 1.2, 0, b.z + b.nz * 1.2); d.rotation.set(0, Math.atan2(-b.nx, -b.nz), 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = !glass; m.receiveShadow = true;
      return m;
    });
    const panel = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 0.8).translate(2.6, 3.2, 0.62), new THREE.MeshStandardMaterial({ map: sign.map, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: sign.map, emissiveIntensity: 0.15, side: THREE.DoubleSide }), BUS_STOPS.length);
    BUS_STOPS.forEach((b, i) => { d.position.set(b.x + b.nx * 1.2, 0, b.z + b.nz * 1.2); d.rotation.set(0, Math.atan2(-b.nx, -b.nz), 0); d.updateMatrix(); panel.setMatrixAt(i, d.matrix); });
    panel.instanceMatrix.needsUpdate = true; panel.computeBoundingSphere();
    return [...out, panel];
  }, []);
  // on foot at a stop: catch the bus to another town on the line
  useEffect(() => register(BUS_STOPS.map((b) => ({
    id: `stop:${b.id}`, x: b.x + b.nx * 1.2, z: b.z + b.nz * 1.2, r: 3.2, icon: 'board',
    label: () => L(`Bus stop · line ${b.line} · catch the bus`, `محطة حافلات · الخط ${b.line} · اركب الحافلة`),
    act: () => openModal({ type: 'busstop', stop: b.id }),
  }))), []);
  return <group>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
export const stopName = (node) => (NAMES[node] ? L(NAMES[node][1], NAMES[node][0]) : node);
void BUS_ROUTES;

export default function RoadSignage() {
  return (
    <group>
      <Pictograms />
      <Boards />
      <Roundabouts />
      <BusStops />
    </group>
  );
}
