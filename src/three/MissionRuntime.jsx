import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { useGame } from '../store/useGame.js';
import { MISSION_BY_ID } from '../data/missions.js';
import { vehicle } from '../game/vehicleState.js';
import { L } from '../i18n/core.js';
import { placeName } from '../ui/HUD.jsx';

const TYPE_COLOR = {
  checkpoint: '#4cc9f0', finish: '#f2c14e', photo: '#f2c14e', pickup: '#80ed99', dropoff: '#80ed99',
  quiz: '#ffffff', speed: '#ff3b4f', visit: '#c77dff',
};

function Checkpoint({ cp, state }) {
  const ring = useRef();
  const color = TYPE_COLOR[cp.type] || '#4cc9f0';
  const on = state === 'current';
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const t = clock.elapsedTime;
    ring.current.rotation.z = t * 0.6;
    ring.current.scale.setScalar(on ? 1 + Math.sin(t * 4) * 0.04 : 1);
  });
  if (state === 'done') return null;
  return (
    <group position={[cp.x, 0, cp.z]}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.25}>
        <torusGeometry args={[cp.r, on ? 0.45 : 0.25, 8, 64]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={on ? 1 : 0.45} />
      </mesh>
      <mesh position-y={30}>
        <cylinderGeometry args={[cp.r * 0.98, cp.r, 60, 40, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={on ? 0.13 : 0.05} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {on && (
        <mesh position-y={9}>
          <octahedronGeometry args={[1.8, 0]} />
          <meshBasicMaterial color={color} toneMapped={false} wireframe />
        </mesh>
      )}
      {cp.type === 'speed' && [-1, 1].map((s) => (
        <mesh key={s} position={[s * cp.r, 3, 0]}>
          <boxGeometry args={[0.6, 6, 0.6]} />
          <meshStandardMaterial color="#222" emissive="#ff1a2e" emissiveIntensity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Collectible({ p }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const d = Math.hypot(p.x - vehicle.x, p.z - vehicle.z);
    ref.current.visible = d < 75;
    ref.current.rotation.y = clock.elapsedTime * 2;
    ref.current.position.y = 2.2 + Math.sin(clock.elapsedTime * 3 + p.x) * 0.4;
  });
  return (
    <group ref={ref} position={[p.x, 2, p.z]}>
      <mesh castShadow>
        <octahedronGeometry args={[1.1, 0]} />
        <meshStandardMaterial color="#f2c14e" emissive="#c77d1a" emissiveIntensity={0.9} metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-1.9}>
        <ringGeometry args={[1.6, 2.2, 32]} />
        <meshBasicMaterial color="#f2c14e" transparent opacity={0.6} toneMapped={false} />
      </mesh>
    </group>
  );
}

// Floating chevron above the car pointing at the next objective.
function GuideArrow() {
  const ref = useRef();
  useFrame(({ clock }) => {
    const n = vehicle.nav;
    const g = ref.current;
    if (!g) return;
    g.visible = !!n && n.dist > 22;
    if (!n) return;
    g.position.set(vehicle.x, 3.6 + Math.sin(clock.elapsedTime * 3) * 0.12, vehicle.z);
    g.rotation.y = Math.atan2(n.x - vehicle.x, n.z - vehicle.z);
  });
  return (
    <group ref={ref} visible={false}>
      <mesh position={[0, 0, 1.6]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.7, 1.6, 3]} />
        <meshBasicMaterial color="#f2c14e" toneMapped={false} />
      </mesh>
    </group>
  );
}

function RouteLine() {
  const [pts, setPts] = useState(null);
  const t = useRef(0);
  const line = useRef();
  useFrame((_, dt) => {
    if (line.current?.material) line.current.material.dashOffset -= dt * 6;
    t.current += dt;
    if (t.current < 0.3) return;
    t.current = 0;
    const route = vehicle.route;
    if (!route || route.length < 1) { if (pts) setPts(null); return; }
    const out = [[vehicle.x, 0.6, vehicle.z], ...route.map(([x, z]) => [x, 0.6, z])];
    setPts(out);
  });
  if (!pts || pts.length < 2) return null;
  return <Line ref={line} points={pts} color="#f2c14e" lineWidth={4} dashed dashSize={5} gapSize={3} transparent opacity={0.9} toneMapped={false} />;
}

export default function MissionRuntime() {
  const active = useGame((s) => s.active);
  const gps = useGame((s) => s.gps);
  const m = active ? MISSION_BY_ID[active.id] : null;
  const inside = useRef({});
  const hold = useRef(0);
  const gpsT = useRef(0);

  useEffect(() => { inside.current = {}; hold.current = 0; vehicle.hold = 0; }, [active?.id, active?.idx]);

  // build the visible route for the current objective
  useFrame((_, dt) => {
    const s = useGame.getState();
    const a = s.active;
    const now = performance.now();
    if (!a || !m) {
      vehicle.signal = null;
      if (s.gps) {
        const d = Math.hypot(s.gps.x - vehicle.x, s.gps.z - vehicle.z);
        vehicle.nav = { x: s.gps.x, z: s.gps.z, label: s.gps.name, dist: d };
        // trim the road route as the car progresses
        const r = s.gps.route;
        let i = 0, best = Infinity;
        r.forEach(([x, z], k) => { const dd = Math.hypot(x - vehicle.x, z - vehicle.z); if (dd < best) { best = dd; i = k; } });
        vehicle.route = r.slice(Math.min(i + 1, r.length - 1));
        gpsT.current += dt;
        if (best > 160 && gpsT.current > 3) { gpsT.current = 0; s.refreshGps(); }
        if (d < 30) { s.toast(L('You have arrived', 'وصلت إلى وجهتك'), placeName(s.gps), 'gps'); s.setGps(null); }
      } else { vehicle.nav = null; vehicle.route = null; }
      return;
    }
    if (a.status === 'countdown') {
      if (now >= a.countdownEnd) s.beginRunning();
    }
    const elapsed = a.status === 'running' ? (now - a.startTime) / 1000 : 0;
    if (a.status === 'running') {
      if (m.timeLimit && elapsed > m.timeLimit) { s.failMission('time'); return; }
      if (m.maxHits != null && vehicle.hits - a.hitsAtStart > m.maxHits) { s.failMission('hits'); return; }
    }

    // targets
    let targets = [];
    if (m.kind === 'hidden') {
      const left = m.items.map((p, i) => ({ ...p, i })).filter((p) => !a.collected.includes(p.i));
      let nd = Infinity, near = null;
      left.forEach((p) => {
        const d = Math.hypot(p.x - vehicle.x, p.z - vehicle.z);
        if (d < nd) { nd = d; near = p; }
        if (a.status === 'running' && d < 6) s.collectItem(p.i);
      });
      vehicle.signal = near ? nd : null;
      // the hint only points to the search area, not the exact spot
      vehicle.nav = near ? { x: m.start.x, z: m.start.z, label: L('Search area', 'منطقة البحث'), dist: Math.hypot(m.start.x - vehicle.x, m.start.z - vehicle.z) } : null;
      vehicle.route = vehicle.nav && vehicle.nav.dist > 120 ? [[m.start.x, m.start.z]] : null;
      return;
    }
    vehicle.signal = null;
    if (m.anyOrder) targets = m.checkpoints.map((c, i) => ({ ...c, i })).filter((c) => !a.visited.includes(c.i));
    else if (a.idx < m.checkpoints.length) targets = [{ ...m.checkpoints[a.idx], i: a.idx }];

    // route: next target(s) in order (nearest-first for any-order missions)
    let route = [];
    if (m.anyOrder) {
      let px = vehicle.x, pz = vehicle.z;
      const left = [...targets];
      while (left.length) {
        left.sort((p, q) => Math.hypot(p.x - px, p.z - pz) - Math.hypot(q.x - px, q.z - pz));
        const n = left.shift(); route.push([n.x, n.z]); px = n.x; pz = n.z;
      }
    } else route = m.checkpoints.slice(a.idx, a.idx + 3).map((c) => [c.x, c.z]);
    vehicle.route = route;
    const first = route[0];
    vehicle.nav = first ? { x: first[0], z: first[1], label: targets[0]?.label, dist: Math.hypot(first[0] - vehicle.x, first[1] - vehicle.z) } : null;

    if (a.status !== 'running') return;
    for (const c of targets) {
      const d = Math.hypot(c.x - vehicle.x, c.z - vehicle.z);
      const isIn = d < c.r;
      const was = inside.current[c.i];
      inside.current[c.i] = isIn;
      if (!isIn) { if (c.type === 'photo') { hold.current = 0; vehicle.hold = 0; } continue; }
      if (c.type === 'photo') {
        if (vehicle.kmh < 20) hold.current += dt; else hold.current = Math.max(0, hold.current - dt);
        vehicle.hold = Math.min(1, hold.current / (m.holdTime || 2));
        if (hold.current >= (m.holdTime || 2)) { vehicle.hold = 0; s.reachCheckpoint(c.i); s.toast(L('Photo captured', 'التُقطت الصورة'), c.label, 'cp'); }
        continue;
      }
      if (c.type === 'speed') {
        if (!was) {
          if (vehicle.kmh >= m.minSpeed) { s.setActive({ trapMsg: L(`${Math.round(vehicle.kmh)} km/h · trap passed`, `${Math.round(vehicle.kmh)} كم/س · تمّ عبور الرادار`) }); s.reachCheckpoint(c.i); }
          else s.setActive({ trapMsg: L(`Too slow: ${Math.round(vehicle.kmh)} km/h · go back and retry`, `بطيء جدّاً: ${Math.round(vehicle.kmh)} كم/س · ارجع وأعد المحاولة`) });
        }
        continue;
      }
      s.reachCheckpoint(c.i);
      break;
    }
  });

  const cps = useMemo(() => (m ? m.checkpoints : []), [m]);
  return (
    <group>
      {m && m.kind !== 'hidden' && cps.map((c, i) => {
        let st = 'future';
        if (m.anyOrder) st = active.visited.includes(i) ? 'done' : 'current';
        else st = i < active.idx ? 'done' : i === active.idx ? 'current' : i <= active.idx + 2 ? 'future' : 'hidden';
        if (st === 'hidden') return null;
        return <Checkpoint key={`${m.id}-${i}`} cp={c} state={st} />;
      })}
      {m && m.kind === 'hidden' && m.items.map((p, i) => (active.collected.includes(i) ? null : <Collectible key={`${m.id}-${i}`} p={p} />))}
      {gps && !m && <Checkpoint cp={{ x: gps.x, z: gps.z, r: 26, type: 'finish' }} state="current" />}
      <RouteLine />
      <GuideArrow />
    </group>
  );
}
