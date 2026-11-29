// Monument plazas at the 24 governorate entrances: paving, zellige star, marble pedestal with
// bilingual plaques, landscaping, lanterns, night illumination, roadside welcome sign and souvenir.
import { useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MONUMENT_SITES } from '../data/monumentSites.js';
import { MONUMENTS } from '../data/monuments.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { SCULPTURES } from './Sculptures.jsx';
import { vehicle } from '../game/vehicleState.js';
import { mon, tickMonuments } from '../game/monuments.js';
import { useGame } from '../store/useGame.js';

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const SHARED = {};
function shared() {
  if (SHARED.paving) return SHARED;
  SHARED.paving = tex(1024, 1024, (x, w) => {
    x.fillStyle = '#d9ccb0'; x.fillRect(0, 0, w, w);
    x.translate(w / 2, w / 2);
    // concentric rings of cut stone
    for (let r = 60; r < w / 2; r += 46) {
      const n = Math.round((Math.PI * 2 * r) / 70);
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
        const v = 200 + Math.random() * 30;
        x.fillStyle = `rgb(${v},${v - 12},${v - 34})`;
        x.beginPath(); x.arc(0, 0, r + 44, a0 + 0.005, a1 - 0.005); x.arc(0, 0, r + 2, a1 - 0.005, a0 + 0.005, true); x.fill();
      }
    }
  });
  SHARED.zellige = tex(1024, 1024, (x, w) => {
    // eight-pointed star zellige medallion in Tunisian blue, white, green and terracotta
    x.fillStyle = '#f4efe4'; x.fillRect(0, 0, w, w);
    x.translate(w / 2, w / 2);
    const star = (R, col) => { x.fillStyle = col; for (let k = 0; k < 2; k++) { x.save(); x.rotate((k * Math.PI) / 4); x.fillRect(-R, -R, R * 2, R * 2); x.restore(); } };
    star(470, '#1f5fae'); star(420, '#f4efe4'); star(380, '#2c7a55'); star(330, '#f4efe4'); star(290, '#b5653a'); star(240, '#f4efe4'); star(200, '#1f5fae');
    for (let k = 0; k < 16; k++) { x.save(); x.rotate((k * Math.PI) / 8); x.fillStyle = k % 2 ? '#e8b33a' : '#ffffff'; x.beginPath(); x.moveTo(0, -60); x.lineTo(30, -170); x.lineTo(0, -190); x.lineTo(-30, -170); x.fill(); x.restore(); }
    x.fillStyle = '#e70013'; x.beginPath(); x.arc(0, 0, 40, 0, 7); x.fill();
  });
  return SHARED;
}

function Plaque({ gov, y, z, ry }) {
  const t = useMemo(() => {
    const m = MONUMENTS[gov], g = GOV_BY_ID[gov];
    return tex(768, 384, (x, w, h) => {
      x.fillStyle = '#2a2420'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#d9b45a'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#e8c76a'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = "700 66px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText(m.ar, w / 2, 96, w - 80);
      x.font = "700 52px Cinzel, serif"; x.fillText(m.specialty.toUpperCase(), w / 2, 196, w - 80);
      x.font = "500 34px Manrope, sans-serif"; x.fillStyle = '#efe6cf'; x.fillText(`${g.en} · ${g.ar}`, w / 2, 286, w - 80);
    });
  }, [gov]);
  return <mesh position={[0, y, z]} rotation-y={ry}><planeGeometry args={[3.6, 1.8]} /><meshStandardMaterial map={t} roughness={0.4} metalness={0.3} /></mesh>;
}

function WelcomeSign({ gov }) {
  const t = useMemo(() => {
    const g = GOV_BY_ID[gov];
    return tex(1024, 384, (x, w, h) => {
      const grd = x.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#1f5fae'); grd.addColorStop(1, '#174a8a');
      x.fillStyle = grd; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#fff'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = "700 64px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; x.fillText(`مرحبا بكم في ولاية ${g.ar}`, w / 2, 110, w - 60);
      x.font = "800 58px Manrope, sans-serif"; x.fillText(`WELCOME TO ${g.en.toUpperCase()}`, w / 2, 220, w - 60);
      x.font = "600 34px Manrope, sans-serif"; x.fillStyle = '#f3d98f'; x.fillText(`${g.en} Governorate · ${MONUMENTS[gov].specialty}`, w / 2, 310, w - 60);
    });
  }, [gov]);
  return (
    <group position={[7.5, 0, 20.5]}>
      {[-2.4, 2.4].map((x) => <mesh key={x} position={[x, 2.2, 0]} castShadow><boxGeometry args={[0.35, 4.4, 0.35]} /><meshStandardMaterial color="#e9e2d2" /></mesh>)}
      <mesh position={[0, 4.6, 0]} castShadow><boxGeometry args={[5.6, 2.1, 0.18]} /><meshStandardMaterial color="#174a8a" /></mesh>
      <mesh position={[0, 4.6, 0.1]}><planeGeometry args={[5.4, 2.0]} /><meshStandardMaterial map={t} emissiveMap={t} emissive="#ffffff" emissiveIntensity={0.18} /></mesh>
    </group>
  );
}

function Lantern({ p }) {
  const glow = useRef();
  useFrame(() => { if (glow.current) glow.current.emissiveIntensity = mon.night ? 2.4 : 0.15; });
  return (
    <group position={p}>
      <mesh position={[0, 2.2, 0]}><cylinderGeometry args={[0.1, 0.16, 4.4, 8]} /><meshStandardMaterial color="#2b2b2e" metalness={0.7} roughness={0.4} /></mesh>
      <mesh position={[0, 4.75, 0]}><cylinderGeometry args={[0.32, 0.22, 0.7, 8]} /><meshStandardMaterial ref={glow} color="#fff1c4" emissive="#ffc46a" emissiveIntensity={0.15} toneMapped={false} /></mesh>
      <mesh position={[0, 5.25, 0]}><coneGeometry args={[0.42, 0.45, 8]} /><meshStandardMaterial color="#b8892e" metalness={0.8} roughness={0.3} /></mesh>
    </group>
  );
}

function Planter({ p, ry, tree }) {
  const flowers = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: (Math.random() - 0.5) * 3.2, z: (Math.random() - 0.5) * 1.4, c: ['#e2548a', '#f2c14e', '#d81b4a', '#9b5de5', '#ffffff'][i % 5] })), []);
  return (
    <group position={p} rotation-y={ry}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow><boxGeometry args={[4, 0.9, 2]} /><meshStandardMaterial color="#efe7d6" /></mesh>
      <mesh position={[0, 0.92, 0]}><boxGeometry args={[3.7, 0.05, 1.7]} /><meshStandardMaterial color="#5b4630" /></mesh>
      {flowers.map((f, i) => <mesh key={i} position={[f.x, 1.15, f.z]}><sphereGeometry args={[0.2, 8, 6]} /><meshStandardMaterial color={f.c} /></mesh>)}
      {tree === 'palm' ? (
        <group>
          <mesh position={[0, 4.3, 0]} castShadow><cylinderGeometry args={[0.22, 0.32, 7, 8]} /><meshStandardMaterial color="#7a5a3a" /></mesh>
          {Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return <mesh key={k} position={[0, 7.7, 0]} rotation={[Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15]}><coneGeometry args={[0.35, 3.6, 4]} /><meshStandardMaterial color="#4d8a3a" side={THREE.DoubleSide} /></mesh>; })}
        </group>
      ) : (
        <group>
          <mesh position={[0, 1.9, 0]} castShadow><cylinderGeometry args={[0.18, 0.28, 2, 8]} /><meshStandardMaterial color="#6b4a2f" /></mesh>
          <mesh position={[0, 3.4, 0]} castShadow><icosahedronGeometry args={[1.5, 1]} /><meshStandardMaterial color={tree === 'cypress' ? '#2f5a33' : '#6f8a4e'} flatShading /></mesh>
        </group>
      )}
    </group>
  );
}

function Souvenir({ site }) {
  const collected = useGame((s) => !!s.monuments[site.gov]?.souvenir);
  const g = useRef();
  const Sculpt = SCULPTURES[site.gov];
  useFrame(({ clock }) => { if (g.current) { g.current.rotation.y = clock.elapsedTime * 1.4; g.current.position.y = 1.3 + Math.sin(clock.elapsedTime * 2.5) * 0.25; } });
  if (collected) return null;
  const lx = site.souvenir.x - site.x, lz = site.souvenir.z - site.z;
  // world offset -> plaza-local (the group is rotated by site.h)
  const c = Math.cos(site.h), s = Math.sin(site.h);
  const px = lx * c - lz * s, pz = lx * s + lz * c;
  return (
    <group position={[px, 0, pz]}>
      <group ref={g} scale={0.13}><Sculpt /></group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.08}><ringGeometry args={[1.6, 2.1, 40]} /><meshBasicMaterial color="#f2c14e" toneMapped={false} transparent opacity={0.85} /></mesh>
      <mesh position-y={6}><cylinderGeometry args={[1.5, 1.6, 12, 24, 1, true]} /><meshBasicMaterial color="#f2c14e" transparent opacity={0.08} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} /></mesh>
    </group>
  );
}

function Monument({ site }) {
  const S = shared();
  const Sculpt = SCULPTURES[site.gov];
  const biome = GOV_BY_ID[site.gov].biome;
  const tree = biome === 'desert' || biome === 'oasis' || biome === 'coast' ? 'palm' : biome === 'north' ? 'cypress' : 'olive';
  const up = useRef([]);
  useFrame(() => up.current.forEach((m) => m && (m.emissiveIntensity = mon.night ? 3 : 0)));
  return (
    <group position={[site.x, 0, site.z]} rotation-y={site.h}>
      {/* stepped circular platform with stone paving and a zellige star medallion */}
      <mesh position={[0, 0.15, 0]} receiveShadow castShadow><cylinderGeometry args={[13.2, 13.5, 0.3, 64]} /><meshStandardMaterial color="#cdbf9f" roughness={0.9} /></mesh>
      <mesh position={[0, 0.31, 0]} rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[13.1, 64]} /><meshStandardMaterial map={S.paving} roughness={0.85} /></mesh>
      <mesh position={[0, 0.55, 0]} receiveShadow castShadow><cylinderGeometry args={[7.4, 7.6, 0.5, 48]} /><meshStandardMaterial color="#efe9dc" roughness={0.5} /></mesh>
      <mesh position={[0, 0.81, 0]} rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[7.3, 48]} /><meshStandardMaterial map={S.zellige} roughness={0.3} metalness={0.1} /></mesh>
      {/* paved path to the road */}
      <mesh position={[0, 0.2, 18]} receiveShadow><boxGeometry args={[4.4, 0.18, 11]} /><meshStandardMaterial map={S.paving} color="#efe6d0" roughness={0.9} /></mesh>
      {/* octagonal marble pedestal with gold band and plaques */}
      <mesh position={[0, 2.1, 0]} castShadow receiveShadow><cylinderGeometry args={[3.0, 3.4, 2.6, 8]} /><meshStandardMaterial color="#f4efe4" roughness={0.25} metalness={0.05} /></mesh>
      <mesh position={[0, 3.35, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[3.02, 0.1, 8, 8]} /><meshStandardMaterial color="#d4a73a" metalness={0.9} roughness={0.25} /></mesh>
      <Plaque gov={site.gov} y={2.05} z={3.2} ry={0} />
      <Plaque gov={site.gov} y={2.05} z={-3.2} ry={Math.PI} />
      {/* the sculpture */}
      <group position={[0, 3.4, 0]}><Sculpt /></group>
      {/* uplights */}
      {[0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; return (
        <mesh key={k} position={[Math.cos(a) * 4.2, 0.85, Math.sin(a) * 4.2]}><cylinderGeometry args={[0.25, 0.3, 0.12, 12]} /><meshStandardMaterial ref={(m) => (up.current[k] = m)} color="#fff3d6" emissive="#ffd08a" emissiveIntensity={0} toneMapped={false} /></mesh>
      ); })}
      {[45, 135, 225, 315].map((deg, i) => { const a = (deg * Math.PI) / 180; return <Planter key={i} p={[Math.cos(a) * 10, 0.3, Math.sin(a) * 10]} ry={-a + Math.PI / 2} tree={tree} />; })}
      {[20, 160, 200, 340].map((deg, i) => { const a = (deg * Math.PI) / 180; return <Lantern key={i} p={[Math.cos(a) * 12.4, 0.3, Math.sin(a) * 12.4]} />; })}
      <WelcomeSign gov={site.gov} />
      <Souvenir site={site} />
    </group>
  );
}

export default function Monuments() {
  const [mounted, setMounted] = useState([]);
  const t = useRef(0);
  const three = useThree();
  const spot = useRef(), target = useRef();
  mon.three = three;
  useFrame((_, dt) => {
    tickMonuments(Math.min(dt, 0.05));
    const tod = useGame.getState().settings.timeOfDay;
    mon.night = tod === 'night' || tod === 'dawn';
    // progressive mounting: only monuments within reach are built (keeps start-up instant)
    t.current += dt;
    if (t.current > 0.8) {
      t.current = 0;
      const want = MONUMENT_SITES.filter((s) => Math.hypot(s.x - vehicle.x, s.z - vehicle.z) < 1400).map((s) => s.gov);
      if (want.join() !== mounted.join()) setMounted(want);
    }
    // a single real spotlight floods the nearest monument at night
    const n = mon.nearest;
    if (spot.current && n) {
      spot.current.intensity = mon.night && mon.dist < 400 ? 900 : 0;
      spot.current.position.set(n.x + Math.sin(n.h) * 16, 2, n.z + Math.cos(n.h) * 16);
      target.current.position.set(n.x, 9, n.z);
      target.current.updateMatrixWorld();
      spot.current.target = target.current;
    }
  });
  return (
    <group>
      {MONUMENT_SITES.filter((s) => mounted.includes(s.gov)).map((s) => <Monument key={s.gov} site={s} />)}
      <spotLight ref={spot} angle={0.55} penumbra={0.7} distance={80} decay={1.4} color="#ffe2b0" intensity={0} />
      <object3D ref={target} />
    </group>
  );
}
