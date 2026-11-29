// 3D layer for the emergency system: Tunisian police car, SAMU ambulance, flatbed recovery truck,
// crews, stretcher, damaged cars, cones, debris, smoke, skid marks and the repair garage.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { em, tick, useEm } from '../game/emergency.js';
import { traffic } from '../game/traffic.js';
import { vehicle } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';

// ---------------------------------------------------------------- textures
function textTex(draw, w = 512, h = 128) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function crescent(ctx, cx, cy, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(cx + r * 0.38, cy, r * 0.82, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
const TEX = {};
function tex() {
  if (TEX.police) return TEX;
  TEX.police = textTex((x, w, h) => {
    x.fillStyle = '#1446a0'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "700 52px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText('الشرطة', w * 0.3, h / 2 + 4);
    x.font = "900 54px Manrope, 'Segoe UI', sans-serif"; x.fillText('POLICE', w * 0.72, h / 2 + 2);
  });
  TEX.policeHood = textTex((x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1446a0'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "900 70px Manrope, 'Segoe UI', sans-serif"; x.fillText('POLICE', w / 2, h / 2);
  }, 512, 128);
  TEX.amb = textTex((x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#d0141e'; x.fillRect(0, h * 0.62, w, h * 0.14);
    x.fillStyle = '#1f5fae'; x.fillRect(0, h * 0.78, w, h * 0.06);
    crescent(x, w * 0.16, h * 0.34, h * 0.22, '#d0141e');
    x.fillStyle = '#d0141e'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "700 64px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText('إسعاف', w * 0.52, h * 0.3);
    x.font = "900 40px Manrope, 'Segoe UI', sans-serif"; x.fillText('AMBULANCE', w * 0.52, h * 0.52);
    x.fillStyle = '#1f5fae'; x.font = "900 42px Manrope, 'Segoe UI', sans-serif"; x.fillText('SAMU 190', w * 0.86, h * 0.3);
  }, 1024, 256);
  TEX.ambFront = textTex((x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.save(); x.scale(-1, 1); x.fillStyle = '#d0141e'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "900 64px Manrope, 'Segoe UI', sans-serif"; x.fillText('AMBULANCE', -w / 2, h / 2); x.restore();
  }, 512, 128);
  TEX.ambRear = textTex((x, w, h) => {
    for (let i = -h; i < w; i += 40) { x.fillStyle = (i / 40) % 2 ? '#d0141e' : '#f6d21e'; x.beginPath(); x.moveTo(i, h); x.lineTo(i + 20, h); x.lineTo(i + 20 + h, 0); x.lineTo(i + h, 0); x.fill(); }
    x.fillStyle = '#ffffff'; x.fillRect(w * 0.3, h * 0.15, w * 0.4, h * 0.7);
    crescent(x, w * 0.5, h * 0.5, h * 0.25, '#d0141e');
  }, 256, 256);
  TEX.tow = textTex((x, w, h) => {
    x.fillStyle = '#f29d1f'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1b1b1b'; x.fillRect(0, h * 0.78, w, h * 0.22);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1b1b1b';
    x.font = "900 54px Manrope, 'Segoe UI', sans-serif"; x.fillText('DEPANNAGE 24/24', w / 2, h * 0.3);
    x.font = "700 40px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText('إغاثة الطريق · نقل السيارات', w / 2, h * 0.6);
    x.fillStyle = '#f29d1f'; x.font = "800 26px Manrope, 'Segoe UI', sans-serif"; x.fillText('REMORQUAGE · ASSISTANCE ROUTIERE', w / 2, h * 0.89);
  }, 1024, 256);
  TEX.garage = textTex((x, w, h) => {
    x.fillStyle = '#c4161c'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = "700 70px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText('ميكانيك السيارات', w * 0.5, h * 0.36);
    x.font = "900 54px Manrope, 'Segoe UI', sans-serif"; x.fillText('GARAGE · DEPANNAGE', w * 0.5, h * 0.74);
  }, 1024, 256);
  return TEX;
}

const night = () => useGame.getState().settings.timeOfDay === 'night' || useGame.getState().settings.timeOfDay === 'dawn';
const flash = (rate, phase = 0) => Math.sin(em.time * rate + phase) > 0;

// ---------------------------------------------------------------- shared pieces
function Wheels({ pos, r = 0.38, w = 0.3, unit }) {
  const ref = useRef();
  useFrame(() => { if (ref.current) ref.current.children.forEach((c) => { c.children[0].rotation.x = (unit.travelled || 0) / r; }); });
  return (
    <group ref={ref}>
      {pos.map(([x, z], i) => (
        <group key={i} position={[x, r, z]}>
          <group>
            <mesh rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[r, r, w, 18]} /><meshStandardMaterial color="#121212" roughness={0.9} /></mesh>
            <mesh rotation-z={Math.PI / 2} position-x={x > 0 ? w / 2 + 0.01 : -w / 2 - 0.01}><cylinderGeometry args={[r * 0.6, r * 0.6, 0.02, 14]} /><meshStandardMaterial color="#b8bcc2" metalness={0.8} roughness={0.3} /></mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

function Lamp({ position, size = [0.42, 0.16, 0.3], color, rate = 18, phase = 0, light }) {
  const m = useRef(), l = useRef();
  const off = useMemo(() => new THREE.Color(color).multiplyScalar(0.18), [color]);
  const on = useMemo(() => new THREE.Color(color).multiplyScalar(2.2), [color]);
  useFrame(() => {
    const lit = flash(rate, phase);
    if (m.current) m.current.color.copy(lit ? on : off);
    if (l.current) l.current.intensity = lit && night() ? 26 : 0;
  });
  return (
    <group position={position}>
      <mesh><boxGeometry args={size} /><meshBasicMaterial ref={m} color={color} toneMapped={false} /></mesh>
      {light && <pointLight ref={l} color={color} distance={26} decay={1.6} intensity={0} />}
    </group>
  );
}

// the player's hair and beard (set at the barber)
const HAIR = '#22170f';
function Hair({ look }) {
  const hair = { buzz: [0.153, 0.5, 1], fade: [0.156, 0.42, 1.15], classic: [0.163, 0.56, 1.05], long: [0.172, 0.68, 1.05], short: [0.16, 0.52, 1] }[look.hair] || [0.16, 0.52, 1];
  return (
    <group position={[0, 1.68, 0]}>
      <mesh position={[0, 0.005, -0.008]} scale={[1, hair[2], 1]}><sphereGeometry args={[hair[0], 14, 10, 0, Math.PI * 2, 0, Math.PI * hair[1]]} /><meshStandardMaterial color={HAIR} roughness={0.9} side={2} /></mesh>
      {look.hair === 'fade' && <mesh position={[0, -0.02, -0.01]}><sphereGeometry args={[0.152, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.16]} /><meshStandardMaterial color={HAIR} transparent opacity={0.35} side={2} /></mesh>}
      {look.beard === 'stubble' && <mesh><sphereGeometry args={[0.153, 14, 10, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.55, Math.PI * 0.35]} /><meshStandardMaterial color={HAIR} transparent opacity={0.35} side={2} /></mesh>}
      {look.beard === 'trimmed' && <mesh position={[0, -0.09, 0.09]}><boxGeometry args={[0.16, 0.08, 0.06]} /><meshStandardMaterial color={HAIR} roughness={0.95} /></mesh>}
      {look.beard === 'full' && <mesh position={[0, -0.08, 0.05]}><sphereGeometry args={[0.135, 12, 8, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.45, Math.PI * 0.45]} /><meshStandardMaterial color={HAIR} roughness={0.95} side={2} /></mesh>}
    </group>
  );
}
export function Crew({ c, kind, colors, look }) {
  const g = useRef(), legL = useRef(), legR = useRef(), armL = useRef(), armR = useRef(), body = useRef();
  const cols = {
    police: { top: '#1d2d50', legs: '#1a2440', cap: '#1d2d50', vest: '#d8f03a' },
    ambulance: { top: '#ffffff', legs: '#1f2a44', cap: null, vest: '#f07b1f' },
    tow: { top: '#e8792a', legs: '#e8792a', cap: '#222', vest: '#3a3a3a' },
    service: { top: '#e8792a', legs: '#e8792a', cap: '#222', vest: '#3a3a3a' },
    player: { top: '#c8001a', legs: '#1f2a44', cap: null, vest: '#c8001a' },
  }[kind] || colors || { top: '#e8e2d2', legs: '#2b3340', cap: null, vest: '#e8e2d2' };
  useFrame(() => {
    if (!g.current) return;
    g.current.visible = c.visible;
    if (!c.visible) return;
    g.current.position.set(c.x, 0, c.z);
    g.current.rotation.y = c.h;
    const t = em.time * 7 + c.k;
    const walking = c.mode === 'walk' || c.mode === 'carry';
    const sw = walking ? Math.sin(t) * 0.5 : 0;
    legL.current.rotation.x = c.mode === 'kneel' ? -1.3 : sw; legR.current.rotation.x = c.mode === 'kneel' ? 0.2 : -sw;
    armL.current.rotation.x = c.mode === 'carry' ? -1.2 : c.mode === 'kneel' ? -0.9 : -sw;
    armR.current.rotation.x = c.mode === 'carry' ? -1.2 : c.mode === 'kneel' ? -0.7 + Math.sin(t * 0.6) * 0.3 : sw;
    armR.current.rotation.z = c.mode === 'wave' ? -2.4 + Math.sin(em.time * 5) * 0.5 : 0;
    body.current.position.y = c.mode === 'kneel' ? -0.45 : Math.abs(sw) * 0.04;
  });
  return (
    <group ref={g} visible={false}>
      <group ref={body}>
        <group ref={legL} position={[-0.13, 0.85, 0]}><mesh position={[0, -0.42, 0]} castShadow><boxGeometry args={[0.18, 0.84, 0.2]} /><meshStandardMaterial color={cols.legs} /></mesh></group>
        <group ref={legR} position={[0.13, 0.85, 0]}><mesh position={[0, -0.42, 0]} castShadow><boxGeometry args={[0.18, 0.84, 0.2]} /><meshStandardMaterial color={cols.legs} /></mesh></group>
        <mesh position={[0, 1.18, 0]} castShadow><boxGeometry args={[0.5, 0.66, 0.28]} /><meshStandardMaterial color={cols.top} /></mesh>
        <mesh position={[0, 1.2, 0]}><boxGeometry args={[0.53, 0.42, 0.3]} /><meshStandardMaterial color={cols.vest} transparent opacity={0.92} /></mesh>
        <group ref={armL} position={[-0.32, 1.46, 0]}><mesh position={[0, -0.3, 0]}><boxGeometry args={[0.13, 0.6, 0.15]} /><meshStandardMaterial color={cols.top} /></mesh></group>
        <group ref={armR} position={[0.32, 1.46, 0]}><mesh position={[0, -0.3, 0]}><boxGeometry args={[0.13, 0.6, 0.15]} /><meshStandardMaterial color={cols.top} /></mesh></group>
        <mesh position={[0, 1.68, 0]}><sphereGeometry args={[0.15, 12, 10]} /><meshStandardMaterial color="#b98a68" /></mesh>
        {look && <Hair look={look} />}
        {cols.cap && <mesh position={[0, 1.82, 0.02]}><cylinderGeometry args={[0.16, 0.16, 0.1, 12]} /><meshStandardMaterial color={cols.cap} /></mesh>}
      </group>
    </group>
  );
}

function useFollow(obj) {
  const g = useRef();
  useFrame(() => {
    if (!g.current) return;
    g.current.position.set(obj.x, obj.y || 0, obj.z);
    g.current.rotation.set(obj.pitch || 0, obj.h, 0, 'YXZ');
  });
  return g;
}

// ---------------------------------------------------------------- vehicles
export function PoliceCar({ u }) {
  const g = useFollow(u);
  const T = tex();
  return (
    <group>
      <group ref={g}>
        <mesh position={[0, 0.72, 0]} castShadow><boxGeometry args={[1.86, 0.72, 4.7]} /><meshStandardMaterial color="#f5f6f7" metalness={0.4} roughness={0.3} /></mesh>
        <mesh position={[0, 1.38, -0.25]} castShadow><boxGeometry args={[1.66, 0.6, 2.3]} /><meshStandardMaterial color="#1b2430" metalness={0.6} roughness={0.1} /></mesh>
        <mesh position={[0, 1.7, -0.25]}><boxGeometry args={[1.62, 0.06, 2.1]} /><meshStandardMaterial color="#f5f6f7" /></mesh>
        {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 0.935, 0.72, 0]} rotation-y={sd * Math.PI / 2}><planeGeometry args={[4.4, 0.55]} /><meshStandardMaterial map={T.police} /></mesh>)}
        <mesh position={[0, 1.085, 1.55]} rotation-x={-Math.PI / 2}><planeGeometry args={[1.5, 0.38]} /><meshStandardMaterial map={T.policeHood} /></mesh>
        <mesh position={[0, 1.76, -0.25]}><boxGeometry args={[1.3, 0.1, 0.34]} /><meshStandardMaterial color="#151515" /></mesh>
        <Lamp position={[-0.36, 1.87, -0.25]} color="#1f5bff" rate={16} light />
        <Lamp position={[0.36, 1.87, -0.25]} color="#1f5bff" rate={16} phase={Math.PI} />
        {[-0.62, 0.62].map((x) => <mesh key={x} position={[x, 0.78, 2.36]}><boxGeometry args={[0.42, 0.14, 0.04]} /><meshBasicMaterial color="#fff6d8" toneMapped={false} /></mesh>)}
        {[-0.7, 0.7].map((x) => <mesh key={x} position={[x, 0.82, -2.36]}><boxGeometry args={[0.36, 0.14, 0.04]} /><meshBasicMaterial color="#a50d16" toneMapped={false} /></mesh>)}
        <Wheels unit={u} pos={[[-0.88, 1.5], [0.88, 1.5], [-0.88, -1.45], [0.88, -1.45]]} />
      </group>
      {u.crew.map((c, i) => <Crew key={i} c={c} kind="police" />)}
    </group>
  );
}

function Ambulance({ u }) {
  const g = useFollow(u);
  const T = tex();
  const dl = useRef(), dr = useRef();
  useFrame(() => { if (dl.current) { dl.current.rotation.y = -u.doors * 1.8; dr.current.rotation.y = u.doors * 1.8; } });
  return (
    <group>
      <group ref={g}>
        <mesh position={[0, 1.55, -0.6]} castShadow><boxGeometry args={[2.2, 2.3, 4.4]} /><meshStandardMaterial color="#fbfbfb" roughness={0.4} /></mesh>
        <mesh position={[0, 1.05, 2.4]} castShadow><boxGeometry args={[2.06, 1.3, 1.8]} /><meshStandardMaterial color="#fbfbfb" roughness={0.4} /></mesh>
        <mesh position={[0, 1.9, 2.05]} rotation-x={-0.35}><boxGeometry args={[1.94, 0.9, 0.9]} /><meshStandardMaterial color="#1b2430" metalness={0.6} roughness={0.1} /></mesh>
        {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 1.105, 1.55, -0.6]} rotation-y={sd * Math.PI / 2}><planeGeometry args={[4.3, 1.08]} /><meshStandardMaterial map={T.amb} /></mesh>)}
        <mesh position={[0, 1.71, 3.31]}><planeGeometry args={[1.6, 0.36]} /><meshStandardMaterial map={T.ambFront} /></mesh>
        {/* rear doors swing open for the stretcher */}
        <group ref={dl} position={[-1.1, 1.5, -2.82]}><mesh position={[0.55, 0, 0]}><boxGeometry args={[1.1, 2.1, 0.06]} /><meshStandardMaterial map={T.ambRear} /></mesh></group>
        <group ref={dr} position={[1.1, 1.5, -2.82]}><mesh position={[-0.55, 0, 0]}><boxGeometry args={[1.1, 2.1, 0.06]} /><meshStandardMaterial map={T.ambRear} /></mesh></group>
        <mesh position={[0, 1.5, -2.78]}><boxGeometry args={[2.1, 2.1, 0.02]} /><meshStandardMaterial color="#3a3d44" /></mesh>
        <mesh position={[0, 2.18, 1.9]}><boxGeometry args={[1.6, 0.12, 0.36]} /><meshStandardMaterial color="#151515" /></mesh>
        <Lamp position={[-0.42, 2.3, 1.9]} color="#ff1f2e" rate={14} light />
        <Lamp position={[0.42, 2.3, 1.9]} color="#2a62ff" rate={14} phase={Math.PI} />
        {[[-1.0, -2.7], [1.0, -2.7], [-1.0, 1.4], [1.0, 1.4]].map(([x, z], i) => <Lamp key={i} position={[x, 2.68, z]} size={[0.18, 0.14, 0.18]} color={i % 2 ? '#2a62ff' : '#ff1f2e'} rate={11} phase={i} />)}
        <Wheels unit={u} r={0.42} pos={[[-0.98, 2.2], [0.98, 2.2], [-0.98, -1.8], [0.98, -1.8]]} />
      </group>
      {u.crew.map((c, i) => <Crew key={i} c={c} kind="ambulance" />)}
    </group>
  );
}

function TowTruck({ u }) {
  const g = useFollow(u);
  const T = tex();
  const bed = useRef(), cable = useRef();
  const v1 = useMemo(() => new THREE.Vector3(), []), v2 = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!bed.current) return;
    bed.current.position.set(0, 1.18 - u.bedSlide * 0.85, -3.9 - u.bedSlide * 1.9);
    bed.current.rotation.x = -0.22 * u.bed;
    // winch cable from the bed head to the damaged car while winching
    const w = u.cargo;
    const show = u.phase === 'winch' && w;
    cable.current.visible = !!show;
    if (show) {
      bed.current.updateWorldMatrix(true, false);
      v1.set(0, 0.5, 6.3).applyMatrix4(bed.current.matrixWorld);
      const eh = w.h + (u.loadDir ? Math.PI : 0);
      v2.set(w.x + Math.sin(eh) * 2.2, (w.y || 0) + 0.55, w.z + Math.cos(eh) * 2.2);
      const d = v1.distanceTo(v2);
      cable.current.position.copy(v1).add(v2).multiplyScalar(0.5);
      cable.current.scale.set(1, d, 1);
      cable.current.lookAt(v2); cable.current.rotateX(Math.PI / 2);
    }
  });
  return (
    <group>
      <group ref={g}>
        {/* cab */}
        <mesh position={[0, 1.6, 3.4]} castShadow><boxGeometry args={[2.36, 2.1, 2.1]} /><meshStandardMaterial color="#f29d1f" roughness={0.45} /></mesh>
        <mesh position={[0, 2.05, 4.46]}><boxGeometry args={[2.1, 0.9, 0.04]} /><meshStandardMaterial color="#1b2430" metalness={0.6} roughness={0.1} /></mesh>
        <mesh position={[0, 0.85, 4.47]}><boxGeometry args={[2.2, 0.36, 0.06]} /><meshStandardMaterial color="#2a2a2a" /></mesh>
        {[-0.8, 0.8].map((x) => <mesh key={x} position={[x, 1.05, 4.48]}><boxGeometry args={[0.36, 0.16, 0.04]} /><meshBasicMaterial color="#fff6d8" toneMapped={false} /></mesh>)}
        <mesh position={[0, 2.72, 3.3]}><boxGeometry args={[1.7, 0.12, 0.34]} /><meshStandardMaterial color="#151515" /></mesh>
        <Lamp position={[-0.5, 2.84, 3.3]} color="#ffae00" rate={9} light />
        <Lamp position={[0.5, 2.84, 3.3]} color="#ffae00" rate={9} phase={Math.PI} />
        {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 1.19, 1.65, 3.35]} rotation-y={sd * Math.PI / 2}><planeGeometry args={[2.0, 0.9]} /><meshStandardMaterial map={T.tow} /></mesh>)}
        {/* chassis */}
        <mesh position={[0, 0.82, -0.6]} castShadow><boxGeometry args={[1.9, 0.5, 8.2]} /><meshStandardMaterial color="#2a2c30" /></mesh>
        {/* tilting / sliding flatbed */}
        <group ref={bed}>
          <mesh position={[0, 0.12, 3.2]} castShadow receiveShadow><boxGeometry args={[2.5, 0.24, 6.6]} /><meshStandardMaterial color="#3d4248" metalness={0.6} roughness={0.5} /></mesh>
          {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 1.24, 0.38, 3.2]}><boxGeometry args={[0.06, 0.3, 6.6]} /><meshStandardMaterial color="#f29d1f" /></mesh>)}
          <mesh position={[0, 0.7, 6.4]}><boxGeometry args={[2.3, 1.1, 0.12]} /><meshStandardMaterial color="#f29d1f" /></mesh>
          <mesh position={[0, 0.5, 6.25]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.18, 0.18, 0.9, 12]} /><meshStandardMaterial color="#222" metalness={0.7} /></mesh>
          {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 0.9, 0.06, -0.15]} rotation-x={0.3}><boxGeometry args={[0.6, 0.06, 0.8]} /><meshStandardMaterial color="#9aa0a6" metalness={0.7} /></mesh>)}
          <Lamp position={[-1.1, 0.35, -0.02]} size={[0.24, 0.1, 0.04]} color="#ff2a2a" rate={6} />
          <Lamp position={[1.1, 0.35, -0.02]} size={[0.24, 0.1, 0.04]} color="#ff2a2a" rate={6} />
        </group>
        <Wheels unit={u} r={0.48} w={0.36} pos={[[-1.0, 3.3], [1.0, 3.3], [-1.0, -2.2], [1.0, -2.2], [-1.0, -3.4], [1.0, -3.4]]} />
      </group>
      <mesh ref={cable} visible={false}><cylinderGeometry args={[0.025, 0.025, 1, 6]} /><meshStandardMaterial color="#222" metalness={0.8} /></mesh>
      {u.crew.map((c, i) => <Crew key={i} c={c} kind="tow" />)}
    </group>
  );
}

// small passenger car used for crashed / departing civilian cars
function CivilCar({ obj, damaged }) {
  const g = useFollow(obj);
  const hz = useRef([]);
  useFrame(() => { hz.current.forEach((m) => m && (m.visible = flash(7))); });
  const color = obj.color || '#e8e8e8';
  const dark = useMemo(() => new THREE.Color(color).multiplyScalar(damaged ? 0.75 : 1).getStyle(), [color, damaged]);
  return (
    <group ref={g}>
      <group rotation={damaged ? [0.02, 0, 0.04] : [0, 0, 0]}>
        <mesh position={[0, 0.65, damaged ? -0.15 : 0]} castShadow><boxGeometry args={[1.8, 0.8, damaged ? 3.9 : 4.2]} /><meshStandardMaterial color={dark} metalness={0.4} roughness={damaged ? 0.7 : 0.3} /></mesh>
        <mesh position={[0, 1.35, -0.2]} castShadow><boxGeometry args={[1.6, 0.62, 2.2]} /><meshStandardMaterial color={damaged ? '#9aa7b3' : '#1e2630'} metalness={0.5} roughness={damaged ? 0.8 : 0.1} /></mesh>
        {damaged && <mesh position={[0, 0.75, 1.85]} rotation-x={0.35}><boxGeometry args={[1.7, 0.4, 0.5]} /><meshStandardMaterial color={dark} roughness={0.8} /></mesh>}
        {[[-0.8, 2.05], [0.8, 2.05], [-0.8, -2.08], [0.8, -2.08]].map(([x, z], i) => (
          <mesh key={i} ref={(m) => (hz.current[i] = m)} position={[x, 0.75, z * (damaged ? 0.95 : 1)]}><boxGeometry args={[0.3, 0.14, 0.06]} /><meshBasicMaterial color="#ffae00" toneMapped={false} /></mesh>
        ))}
        {[[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]].map(([x, z], i) => <mesh key={'w' + i} position={[x, 0.34, z]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.34, 0.34, 0.25, 12]} /><meshStandardMaterial color="#121212" /></mesh>)}
      </group>
    </group>
  );
}

function Patient({ p }) {
  const g = useRef(), blanket = useRef(), stretcher = useRef();
  useFrame(() => {
    if (!g.current) return;
    const s = p.stretcher;
    const on = p.state === 'onstretcher' || p.state === 'loaded';
    g.current.visible = p.state !== 'loaded';
    stretcher.current.visible = !!s && p.state !== 'loaded';
    if (s) { stretcher.current.position.set(s.x, s.y || 0, s.z); stretcher.current.rotation.y = s.h; }
    // the person lies on the ground, then on the stretcher, always covered by a blanket once treated
    g.current.position.set(p.x, on ? (s?.y || 0) + 0.85 : 0.14, p.z);
    g.current.rotation.y = on ? s.h : p.h;
    blanket.current.visible = p.state !== 'down';
  });
  return (
    <group>
      <group ref={g}>
        <mesh position={[0, 0, 0]} rotation-x={Math.PI / 2}><capsuleGeometry args={[0.2, 1.1, 4, 10]} /><meshStandardMaterial color={p.color} /></mesh>
        <mesh position={[0, 0.05, 0.85]}><sphereGeometry args={[0.15, 10, 8]} /><meshStandardMaterial color="#b98a68" /></mesh>
        <mesh ref={blanket} position={[0, 0.16, -0.1]}><boxGeometry args={[0.7, 0.08, 1.4]} /><meshStandardMaterial color="#3d6fb4" roughness={0.9} /></mesh>
      </group>
      <group ref={stretcher} visible={false}>
        <mesh position={[0, 0.72, 0]}><boxGeometry args={[0.66, 0.1, 2.0]} /><meshStandardMaterial color="#f2f2f2" /></mesh>
        <mesh position={[0, 0.64, 0]}><boxGeometry args={[0.7, 0.06, 2.06]} /><meshStandardMaterial color="#9aa0a6" metalness={0.7} /></mesh>
        {[[-0.28, 0.85], [0.28, 0.85], [-0.28, -0.85], [0.28, -0.85]].map(([x, z], i) => <mesh key={i} position={[x, 0.32, z]}><cylinderGeometry args={[0.03, 0.03, 0.64, 6]} /><meshStandardMaterial color="#9aa0a6" metalness={0.7} /></mesh>)}
      </group>
    </group>
  );
}

function Garage({ g }) {
  const T = tex();
  const fx = Math.sin(g.h), fz = Math.cos(g.h);
  return (
    <group position={[g.x - fx * 3, 0, g.z - fz * 3]} rotation-y={g.h}>
      {/* three walls and a roof, open front with a raised roller door */}
      <mesh position={[0, 3, -6]} castShadow receiveShadow><boxGeometry args={[14, 6, 0.4]} /><meshStandardMaterial color="#e7e1d2" /></mesh>
      {[-1, 1].map((sd) => <mesh key={sd} position={[sd * 7, 3, -0.5]} castShadow><boxGeometry args={[0.4, 6, 11]} /><meshStandardMaterial color="#e7e1d2" /></mesh>)}
      <mesh position={[0, 6.1, -0.5]} castShadow><boxGeometry args={[14.6, 0.3, 11.6]} /><meshStandardMaterial color="#d8d1bf" /></mesh>
      <mesh position={[0, 5.3, 5.0]}><boxGeometry args={[13.6, 1.3, 0.3]} /><meshStandardMaterial color="#8d9196" metalness={0.6} roughness={0.4} /></mesh>
      <mesh position={[0, 6.9, 5.25]}><planeGeometry args={[9, 2.25]} /><meshStandardMaterial map={T.garage} emissiveMap={T.garage} emissive="#ffffff" emissiveIntensity={0.25} /></mesh>
      <mesh position={[0, 0.02, -0.5]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[13.6, 11]} /><meshStandardMaterial color="#6b6e72" roughness={0.9} /></mesh>
      {/* car lift, tyres, tool cabinet */}
      <mesh position={[-4.5, 0.6, -3]}><boxGeometry args={[0.3, 1.2, 4]} /><meshStandardMaterial color="#c4161c" /></mesh>
      {[0, 1, 2, 3].map((i) => <mesh key={i} position={[5.5, 0.18 + i * 0.32, -4.5]} rotation-x={Math.PI / 2}><torusGeometry args={[0.42, 0.16, 8, 16]} /><meshStandardMaterial color="#151515" /></mesh>)}
      <mesh position={[5.6, 0.9, -1.5]}><boxGeometry args={[0.8, 1.8, 2]} /><meshStandardMaterial color="#c4161c" /></mesh>
    </group>
  );
}

// ---------------------------------------------------------------- particles & marks
const DEBRIS_MAX = 260, SKID_MAX = 600, CONE_MAX = 60, SMOKE_MAX = 260;

function Debris() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 0.7), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3 }), DEBRIS_MAX);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DEBRIS_MAX * 3).fill(1), 3);
    m.frustumCulled = false; m.count = 0; m.castShadow = true;
    return m;
  }, []);
  const d = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const list = em.debris;
    const n = Math.min(list.length, DEBRIS_MAX);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      d.position.set(p.x, p.y, p.z); d.rotation.set(p.r * 0.5, p.r, p.r * 0.3); d.scale.setScalar(p.s); d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix); mesh.setColorAt(i, c.set(p.c));
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

function Skids() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#151515', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SKID_MAX);
    m.frustumCulled = false; m.count = 0;
    return m;
  }, []);
  const d = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const s = em.skids;
    if (!s.dirty) return;
    s.dirty = false;
    let n = 0;
    for (const k of s.list) {
      if (!k) continue;
      d.position.set(k.x, 0.075, k.z); d.rotation.set(0, k.h, 0); d.scale.set(k.w, 1, 1); d.updateMatrix();
      mesh.setMatrixAt(n++, d.matrix);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

function Cones() {
  const meshes = useMemo(() => {
    const mk = (geo, color) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), CONE_MAX); m.frustumCulled = false; m.count = 0; m.castShadow = true; return m; };
    return [
      mk(new THREE.ConeGeometry(0.28, 0.75, 14).translate(0, 0.45, 0), '#ff5a14'),
      mk(new THREE.CylinderGeometry(0.19, 0.22, 0.12, 14).translate(0, 0.42, 0), '#f4f4f4'),
      mk(new THREE.BoxGeometry(0.6, 0.06, 0.6).translate(0, 0.03, 0), '#1c1c1c'),
    ];
  }, []);
  const d = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    let n = 0;
    for (const c of em.cones) {
      if (n >= CONE_MAX) break;
      let k = Math.min(1, (em.time - c.born) / 0.35);
      if (c.gone) k = Math.max(0, 1 - (em.time - c.gone) / 0.3);
      if (k <= 0) continue;
      d.position.set(c.x, 0, c.z); d.rotation.set(0, 0, 0); d.scale.setScalar(k); d.updateMatrix();
      meshes.forEach((m) => m.setMatrixAt(n, d.matrix));
      n++;
    }
    meshes.forEach((m) => { m.count = n; m.instanceMatrix.needsUpdate = true; });
  });
  return <group>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

function Smoke() {
  const { points, parts } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX * 3), 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX).fill(1), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(SMOKE_MAX), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color('#5b5b5b') } },
      vertexShader: `attribute float aAge; attribute float aSize; varying float vA;
        void main(){ vA = aAge; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * (1.0 + aAge * 2.5) * (300.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA >= 1.0) discard; float a = smoothstep(0.5, 0.0, d) * (1.0 - vA) * 0.55; gl_FragColor = vec4(mix(uColor, vec3(0.85), vA * 0.6), a); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { points: pts, parts: Array.from({ length: SMOKE_MAX }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, size: 1 })) };
  }, []);
  const next = useRef(0), acc = useRef(0);
  useFrame((_, dt) => {
    dt = Math.min(dt, 0.05);
    // emitters: accident scenes + the player's damaged engine bay
    const emitters = [...em.smoke];
    if ((vehicle.damage || 0) > 0.5) emitters.push({ x: vehicle.x + Math.sin(vehicle.heading) * 1.8, z: vehicle.z + Math.cos(vehicle.heading) * 1.8, y: (vehicle.carried?.y || 0) + 1.0, rate: (vehicle.damage - 0.45) * 30 });
    em.wrecks.forEach((w) => { if (w.kind === 'npc' && !w.parked) emitters.push({ x: w.x + Math.sin(w.h) * 1.8, z: w.z + Math.cos(w.h) * 1.8, y: (w.y || 0) + 1, rate: 4 }); });
    acc.current += dt;
    for (const e of emitters) {
      const n = Math.floor(e.rate * dt + Math.random());
      for (let k = 0; k < n; k++) {
        const p = parts[next.current]; next.current = (next.current + 1) % SMOKE_MAX;
        p.x = e.x + (Math.random() - 0.5); p.z = e.z + (Math.random() - 0.5); p.y = e.y;
        p.vx = (Math.random() - 0.5) * 0.6 + 0.4; p.vz = (Math.random() - 0.5) * 0.6; p.vy = 1.2 + Math.random() * 1.2;
        p.age = 0; p.life = 2.5 + Math.random() * 2; p.size = 2 + Math.random() * 2;
      }
    }
    const pos = points.geometry.attributes.position.array, age = points.geometry.attributes.aAge.array, size = points.geometry.attributes.aSize.array;
    parts.forEach((p, i) => {
      if (p.age < 1) { p.age += dt / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 0.99; }
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; age[i] = Math.min(1, p.age); size[i] = p.size;
    });
    points.geometry.attributes.position.needsUpdate = true; points.geometry.attributes.aAge.needsUpdate = true; points.geometry.attributes.aSize.needsUpdate = true;
  });
  return <primitive object={points} />;
}

// ---------------------------------------------------------------- root
export default function Emergency() {
  useEm((s) => s.version); // re-render when units / wrecks / patients / garages change
  useFrame((_, dt) => {
    tick(Math.min(dt, 0.05));
    // emergency vehicles and crashed cars are solid for the player
    for (const u of em.units) if (u.state !== 'done') traffic.push({ x: u.x, z: u.z, r: u.type === 'tow' ? 3.2 : 2.4, unit: true });
    for (const w of em.wrecks) if (w.kind === 'npc' && !w.carriedBy && !w.parked) traffic.push({ x: w.x, z: w.z, r: 2.2, wreck: true });
  });
  return (
    <group>
      {em.units.filter((u) => u.state !== 'done').map((u) => {
        if (u.type === 'police') return <PoliceCar key={u.id} u={u} />;
        if (u.type === 'ambulance') return <Ambulance key={u.id} u={u} />;
        if (u.type === 'tow' || u.type === 'service') return <TowTruck key={u.id} u={u} />;
        return <CivilCar key={u.id} obj={u} damaged />;
      })}
      {em.wrecks.filter((w) => w.kind === 'npc').map((w) => <CivilCar key={w.id} obj={w} damaged />)}
      {em.patients.map((p) => <Patient key={p.id} p={p} />)}
      {em.garages.map((g, i) => <Garage key={i} g={g} />)}
      <Debris />
      <Skids />
      <Cones />
      <Smoke />
    </group>
  );
}
