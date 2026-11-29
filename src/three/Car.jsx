import { useMemo, useRef, useEffect } from 'react';
import { bi } from '../i18n/core.js';
import { MODELS, modelGeometry, decalMaterial, MATS as FLEET_MATS, TYRE_GEO, RIM_GEO, PLATE_GEO, drawPlate } from './fleet.js';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { vehicle, input, UNIT_TO_KMH } from '../game/vehicleState.js';
import { isLand, govIndexAt, BOUNDS } from '../data/geo.js';
import { onRoad, ROAD_NODES } from '../data/roads.js';
import { GOVERNORATES } from '../data/governorates.js';
import { collidersNear } from '../game/world.js';
import { traffic, peds } from '../game/traffic.js';
import { reportCollision, addSkid, em } from '../game/emergency.js';
import { mon } from '../game/monuments.js';
import { tc } from '../game/trafficControl.js';
import { useGame } from '../store/useGame.js';
import { PAINTS, RIMS } from '../data/rewards.js';
import { flagTexture, emblemTexture } from './textures.js';
import { walker, subject } from '../game/onfoot.js';
import { ride } from '../game/rides.js';
import { tickCare } from '../game/carcare.js';
const DIRT = new THREE.Color('#8a7656');

export const MODES = {
  eco: { label: 'ECO', max: 34, accel: 13 },
  sport: { label: 'SPORT', max: 62, accel: 21 },
  turbo: { label: 'TURBO', max: 84, accel: 29 },
};
[['eco', 'اقتصادي'], ['sport', 'رياضي'], ['turbo', 'توربو']].forEach(([k, ar]) => bi(MODES[k], 'label', MODES[k].label, ar));
const CAR_R = 2.1;

// Resolve the car circle (radius CAR_R) against one collider. Returns the corrected position and the
// contact normal, or null. Oriented boxes: { x, z, hw, hd, ry, box: true }; circles: { x, z, r }.
function pushOut(px, pz, c) {
  if (c.box) {
    const cs = Math.cos(c.ry), sn = Math.sin(c.ry);
    const dx = px - c.x, dz = pz - c.z;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    if (Math.abs(lx) > c.hw + CAR_R || Math.abs(lz) > c.hd + CAR_R) return null;
    let qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
    let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
    let nlx, nlz, depth;
    if (d < 1e-5) {
      // centre inside the box: leave through the nearest face
      const penX = c.hw - Math.abs(lx), penZ = c.hd - Math.abs(lz);
      if (penX < penZ) { nlx = Math.sign(lx) || 1; nlz = 0; qx = nlx * c.hw; qz = lz; depth = penX + CAR_R; }
      else { nlx = 0; nlz = Math.sign(lz) || 1; qz = nlz * c.hd; qx = lx; depth = penZ + CAR_R; }
    } else {
      if (d >= CAR_R) return null;
      nlx = ex / d; nlz = ez / d; depth = CAR_R - d;
    }
    const ux = nlx * cs + nlz * sn, uz = -nlx * sn + nlz * cs;
    const cx = c.x + qx * cs + qz * sn, cz = c.z - qx * sn + qz * cs;
    return { x: cx + ux * CAR_R, z: cz + uz * CAR_R, ux, uz, depth, cx, cz };
  }
  const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), min = c.r + CAR_R;
  if (d >= min) return null;
  const ux = d > 1e-5 ? dx / d : 1, uz = d > 1e-5 ? dz / d : 0;
  return { x: c.x + ux * min, z: c.z + uz * min, ux, uz, depth: min - d, cx: c.x + ux * c.r, cz: c.z + uz * c.r };
}

// ---------------------------------------------------------------- model
function profile(points) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
function extrude(points, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(profile(points), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2); // profile x -> world +z (forward)
  return g;
}

function Wheel({ position, rimMat, front, refs }) {
  const g = useRef();
  useEffect(() => { refs.current.push({ g: g.current, front }); }, []);
  const side = position[0] > 0 ? -1 : 1; // inner group is rolled 90°, so local +y points to -x
  return (
    <group position={position}>
      <group ref={g}>
        <group rotation-z={Math.PI / 2}>
          <mesh castShadow>
            <cylinderGeometry args={[0.37, 0.37, 0.3, 24]} />
            <meshStandardMaterial color="#141416" roughness={0.9} />
          </mesh>
          <mesh position={[0, side * 0.152, 0]} material={rimMat}>
            <cylinderGeometry args={[0.26, 0.26, 0.02, 20]} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, side * 0.158, 0]} rotation-y={(i / 5) * Math.PI * 2} material={rimMat}>
              <boxGeometry args={[0.05, 0.03, 0.46]} />
            </mesh>
          ))}
          <mesh position={[0, side * 0.08, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.1, 16]} />
            <meshStandardMaterial color="#c0392b" metalness={0.4} roughness={0.4} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function WavingFlag() {
  const ref = useRef();
  const geo = useMemo(() => new THREE.PlaneGeometry(0.9, 0.6, 18, 8).translate(0.45, 0, 0), []);
  const base = useMemo(() => geo.attributes.position.array.slice(), [geo]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const sp = Math.min(1, Math.abs(vehicle.speed) / 40);
    const amp = 0.06 + sp * 0.16, freq = 6 + sp * 10;
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i];
      p[i + 2] = Math.sin(x * 5 - t * freq) * amp * x + Math.sin(base[i + 1] * 4 + t * 3) * 0.02 * x;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <group position={[-0.72, 0.9, -1.95]}>
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 1.5, 6]} />
        <meshStandardMaterial color="#d8d8dc" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* flag streams backwards (-z) */}
      <mesh ref={ref} geometry={geo} position={[0, 1.15, 0]} rotation-y={Math.PI / 2 + 0.45} castShadow>
        <meshStandardMaterial map={flagTexture()} side={THREE.DoubleSide} roughness={0.7} />
      </mesh>
    </group>
  );
}

function HeadLight() {
  const light = useRef();
  const target = useRef();
  useEffect(() => { light.current.target = target.current; }, []);
  return (
    <group>
      <spotLight ref={light} position={[0, 0.8, 2.2]} angle={0.55} penumbra={0.6} intensity={220} distance={110} decay={1.2} color="#fff6e0" />
      <object3D ref={target} position={[0, 0, 30]} />
    </group>
  );
}

function CarModel({ wheelRefs, body, lights }) {
  const car = useGame((s) => s.car);
  const night = useGame((s) => s.settings.timeOfDay === 'night' || s.settings.timeOfDay === 'dawn');
  const paint = PAINTS.find((p) => p.id === car.paint) || PAINTS[0];
  const rim = RIMS.find((r) => r.id === car.rim) || RIMS[0];

  const geos = useMemo(() => ({
    body: extrude([[-2.3, 0.3], [-2.34, 0.78], [-1.9, 0.93], [1.0, 0.93], [2.02, 0.74], [2.36, 0.52], [2.32, 0.28], [1.9, 0.2], [-1.95, 0.2]], 1.86, 0.08),
    cabin: extrude([[-1.6, 0.9], [-0.68, 1.22], [0.22, 1.24], [1.08, 0.9]], 1.44, 0.06),
  }), []);
  const paintMat = useMemo(() => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08 }), []);
  useEffect(() => {
    paintMat.color.set(paint.color);
    paintMat.metalness = paint.metal;
    paintMat.roughness = paint.rough;
  }, [paint, paintMat]);
  const rimMat = useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.95, roughness: 0.25 }), []);
  useEffect(() => { rimMat.color.set(rim.color); }, [rim, rimMat]);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#0b0f16', metalness: 0.6, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.92 }), []);
  const black = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.55, metalness: 0.3 }), []);
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4 }), []);
  const emblemMat = useMemo(() => new THREE.MeshStandardMaterial({ map: emblemTexture(), transparent: true, roughness: 0.3, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4 }), []);
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f5f3ee', roughness: 0.3, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4 }), []);
  // ---- crash damage: scratched / dulled paint, scuffs, broken headlights, crumpled bumper, hazard lights
  const scratchMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a4a4a', roughness: 0.95, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -6 }), []);
  const headMats = useRef([]), scuffs = useRef([]), hazards = useRef([]), bumper = useRef(), crack = useRef();
  const base = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const d = vehicle.damage || 0;
    base.set(paint.color).lerp(new THREE.Color('#5a5650'), d * 0.28).lerp(DIRT, (vehicle.dirt || 0) * 0.45);
    paintMat.color.copy(base);
    paintMat.roughness = paint.rough + d * 0.5 + (vehicle.dirt || 0) * 0.4;
    paintMat.clearcoat = Math.max(0, 1 - d * 0.8 - (vehicle.dirt || 0) * 0.7);
    scuffs.current.forEach((m, i) => m && (m.visible = d > 0.08 + i * 0.07));
    const broken = d > 0.35;
    headMats.current.forEach((m, i) => m && m.color.set(broken && (i === 0 || d > 0.6) ? '#2a2c30' : night ? '#ffffff' : '#e8f3ff'));
    if (crack.current) crack.current.visible = d > 0.45;
    if (bumper.current) { bumper.current.rotation.x = d > 0.3 ? 0.25 * d : 0; bumper.current.position.y = 0.2 - (d > 0.3 ? d * 0.08 : 0); }
    const blink = (vehicle.disabled || vehicle.carried || d > 0.6) && Math.sin(performance.now() / 160) > 0;
    hazards.current.forEach((m) => m && (m.visible = blink));
  });

  return (
    <group ref={body}>
      <mesh geometry={geos.body} material={paintMat} castShadow receiveShadow />
      <mesh geometry={geos.cabin} material={glass} castShadow />
      <mesh position={[0, 1.255, -0.22]} material={paintMat} castShadow>
        <boxGeometry args={[1.36, 0.04, 0.86]} />
      </mesh>
      {/* splitter, skirts, diffuser */}
      <mesh ref={bumper} position={[0, 0.2, 2.25]} material={black}><boxGeometry args={[1.9, 0.08, 0.3]} /></mesh>
      <mesh position={[0, 0.26, -2.28]} material={black}><boxGeometry args={[1.7, 0.2, 0.2]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.0, 0.22, 0]} material={black}><boxGeometry args={[0.08, 0.12, 2.6]} /></mesh>)}
      {/* wheel arches */}
      {[[-1, 1.42], [1, 1.42], [-1, -1.42], [1, -1.42]].map(([s, z], i) => (
        <mesh key={i} position={[s * 0.98, 0.4, z]} rotation-z={Math.PI / 2} material={black}>
          <cylinderGeometry args={[0.44, 0.44, 0.12, 20, 1, true, 0, Math.PI]} />
        </mesh>
      ))}
      {/* rear wing */}
      <mesh position={[0, 1.24, -2.0]} material={black} castShadow><boxGeometry args={[1.86, 0.05, 0.38]} /></mesh>
      {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 1.08, -2.0]} material={black}><boxGeometry args={[0.06, 0.3, 0.16]} /></mesh>)}
      {/* mirrors */}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.86, 1.0, 0.85]} material={paintMat}><boxGeometry args={[0.22, 0.1, 0.16]} /></mesh>)}
      {/* lights */}
      {[-0.68, 0.68].map((x, i) => (
        <mesh key={x} position={[x, 0.66, 2.2]} rotation-x={-0.5}>
          <boxGeometry args={[0.5, 0.06, 0.18]} />
          <meshBasicMaterial ref={(m) => (headMats.current[i] = m)} color={night ? '#ffffff' : '#e8f3ff'} toneMapped={false} />
        </mesh>
      ))}
      {/* scuffs and scratches revealed as damage grows */}
      {[[1.0, 0.55, 1.6, 1], [-1.0, 0.5, 1.2, -1], [1.0, 0.62, -1.4, 1], [-1.0, 0.6, -0.9, -1], [1.0, 0.45, 0.2, 1], [-1.0, 0.45, 0.6, -1]].map(([x, y, z, sd], i) => (
        <mesh key={'s' + i} ref={(m) => (scuffs.current[i] = m)} position={[x * 0.97 + sd * 0.05, y, z]} rotation-y={sd * Math.PI / 2} material={scratchMat} visible={false}>
          <planeGeometry args={[0.6 + (i % 3) * 0.2, 0.18 + (i % 2) * 0.1]} />
        </mesh>
      ))}
      <mesh ref={crack} position={[0, 1.07, 0.75]} rotation-x={-0.95} visible={false}>
        <planeGeometry args={[1.1, 0.5]} />
        <meshStandardMaterial color="#d8e4ee" transparent opacity={0.45} roughness={1} />
      </mesh>
      {/* hazard lights */}
      {[[-0.85, 0.7, 2.18], [0.85, 0.7, 2.18], [-0.85, 0.82, -2.34], [0.85, 0.82, -2.34], [-1.0, 0.8, 1.9], [1.0, 0.8, 1.9]].map((p, i) => (
        <mesh key={'h' + i} ref={(m) => (hazards.current[i] = m)} position={p} visible={false}>
          <boxGeometry args={[0.22, 0.1, 0.08]} />
          <meshBasicMaterial color="#ffb000" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 0.8, -2.36]}>
        <boxGeometry args={[1.7, 0.06, 0.04]} />
        <meshBasicMaterial color="#ff1a2e" toneMapped={false} ref={lights} />
      </mesh>
      {/* Tunisian livery: emblem on hood + roof, flags on the doors, twin stripes */}
      {car.livery && (
        <group>
          <mesh position={[0, 0.857, 1.5]} rotation-x={-Math.PI / 2 + 0.18} material={emblemMat}><planeGeometry args={[0.86, 0.86]} /></mesh>
          <mesh position={[0, 1.279, -0.22]} rotation-x={-Math.PI / 2} material={emblemMat}><planeGeometry args={[0.66, 0.66]} /></mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 1.012, 0.58, -0.15]} rotation-y={s * Math.PI / 2} material={flagMat}><planeGeometry args={[1.05, 0.7]} /></mesh>
          ))}
          {[-0.5, 0.5].map((x) => (
            <mesh key={x} position={[x, 0.955, -1.45]} rotation-x={-Math.PI / 2} material={stripe}><planeGeometry args={[0.08, 0.85]} /></mesh>
          ))}
        </group>
      )}
      {car.flag && <WavingFlag />}
      <Wheel position={[-0.92, 0.37, 1.42]} rimMat={rimMat} front refs={wheelRefs} />
      <Wheel position={[0.92, 0.37, 1.42]} rimMat={rimMat} front refs={wheelRefs} />
      <Wheel position={[-0.92, 0.37, -1.42]} rimMat={rimMat} refs={wheelRefs} />
      <Wheel position={[0.92, 0.37, -1.42]} rimMat={rimMat} refs={wheelRefs} />
      {night && (
        <group>
          <HeadLight />
          <pointLight position={[0, 0.8, -2.6]} intensity={4} distance={8} color="#ff2030" />
        </group>
      )}
    </group>
  );
}

// ---------------------------------------------------------------- physics
// Player's car when a model other than the CARTHAGO GT is chosen in the Garage (Wallyscar range, saloon, SUV...)
function FleetCar({ model, body, spinRef }) {
  const car = useGame((s) => s.car);
  const plate = useGame((s) => s.papers?.plate);
  const paint = PAINTS.find((p) => p.id === car.paint) || PAINTS[0];
  const M = MODELS[model], g = modelGeometry(model);
  const paintMat = useMemo(() => new THREE.MeshPhysicalMaterial({ clearcoat: 0.8, clearcoatRoughness: 0.15 }), []);
  const clean = useMemo(() => new THREE.Color(), []);
  useEffect(() => { clean.set(M.fixedColor ? M.colors[0] : paint.color); paintMat.metalness = paint.metal; }, [paint, model]);
  // road dust and desert sand dull the paint until the next car wash
  useFrame(() => { const dd = vehicle.dirt || 0; paintMat.color.copy(clean).lerp(DIRT, dd * 0.28); paintMat.roughness = paint.rough + 0.05 + dd * 0.45; paintMat.clearcoat = Math.max(0, 0.8 - dd * 0.75); });
  const plateMat = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 520; c.height = 112;
    drawPlate(c.getContext('2d'), 0, 0, 520, 112, plate || { num: 1, series: 200 });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  }, [plate?.num, plate?.series]);
  const wheels = useRef([]);
  useFrame(() => wheels.current.forEach((w) => w && (w.rotation.x = spinRef.current)));
  return (
    <group ref={body}>
      <mesh geometry={g.paint} material={paintMat} castShadow receiveShadow />
      <mesh geometry={g.fixed} material={FLEET_MATS.fixed} castShadow />
      <mesh geometry={g.glass} material={FLEET_MATS.glass} />
      {g.decal && <mesh geometry={g.decal} material={decalMaterial(model)} />}
      {M.wheels.map(([x, z, r, w], i) => (
        <group key={i} position={[x, r, z]} ref={(o) => (wheels.current[i] = o)} scale={[w, r, r]}>
          <mesh geometry={TYRE_GEO} material={FLEET_MATS.tyre} castShadow /><mesh geometry={RIM_GEO} material={FLEET_MATS.rim} />
        </group>
      ))}
      {M.plates.map((z, k) => (z == null ? null : <mesh key={k} geometry={PLATE_GEO} material={plateMat} position={[0, M.plateY || 0.42, z + (k ? -0.012 : 0.012)]} rotation-y={k ? Math.PI : 0} />))}
    </group>
  );
}

export default function Car() {
  const root = useRef();
  const body = useRef();
  const lights = useRef();
  const wheelRefs = useRef([]);
  const spin = useRef(0);
  const spinOut = spin;
  const model = useGame((s) => s.car?.model || 'gt');
  const acc = useRef({ gov: 0, km: 0, hitCd: 0, lastTp: -1 });
  const pitch = useRef(0), roll = useRef(0);
  const shadowTarget = useRef();

  useFrame((state, rawDt) => {
    if (!(rawDt > 0)) return;
    const dt = Math.min(rawDt, 0.05);
    const s = useGame.getState();
    const a = acc.current;
    tickCare(dt);
    // being recovered: the car rides on the tow truck's flatbed
    if (vehicle.carried) {
      const c = vehicle.carried;
      vehicle.x = c.x; vehicle.z = c.z; vehicle.heading = c.h;
      vehicle.vx = vehicle.vz = 0; vehicle.speed = 0; vehicle.kmh = 0; vehicle.rpm = 0; vehicle.gear = 'N';
      root.current.position.set(c.x, c.y, c.z);
      root.current.rotation.set(c.pitch || 0, c.h, 0, 'YXZ');
      return;
    }
    const frozen = walker.active || !!ride.active || vehicle.disabled || !!tc.insp || !!mon.cam || !!mon.inspect || s.panel === 'garage' || (s.active && (s.active.status === 'countdown' || s.active.status === 'quiz'));
    const mode = MODES[s.speedMode] || MODES.sport;

    const h0 = vehicle.heading;
    let fx = Math.sin(h0), fz = Math.cos(h0);
    let fs = vehicle.vx * fx + vehicle.vz * fz;

    // surface
    const road = onRoad(vehicle.x, vehicle.z);
    vehicle.onRoad = road;
    const biome = GOVERNORATES[vehicle.govIndex]?.biome;
    const surf = road ? 1 : biome === 'desert' ? 0.62 : 0.74;

    const up = frozen ? 0 : input.up, down = frozen ? 0 : input.down;
    const hand = frozen ? 0 : input.brake;
    const wantBoost = !frozen && input.boost && up && vehicle.boost > 0.02;
    vehicle.boosting = !!wantBoost;
    vehicle.boost = Math.max(0, Math.min(1, vehicle.boost + (wantBoost ? -0.22 : 0.06) * dt));
    const phys = s.car?.model && s.car.model !== 'gt' ? MODELS[s.car.model]?.phys : null;
    let maxV = mode.max * (phys ? phys.max : 1) * surf * (wantBoost ? 1.25 : 1) * (vehicle.tyreGrip < 1 ? 0.94 : 1);
    if (!(vehicle.fuel > 0)) maxV = 0;                              // out of fuel: the engine has stopped, the car coasts
    // one-way enforcement: against the flow of a divided autoroute the car can only crawl (turn around!)
    if (tc.wrongWay) maxV = Math.min(maxV, 10 / UNIT_TO_KMH);
    // temporary licence restriction after too many violations
    if ((s.restrictionUntil || 0) > Date.now()) maxV = Math.min(maxV, 50 / UNIT_TO_KMH);
    const accel = mode.accel * (phys ? phys.accel : 1) * (wantBoost ? 1.6 : 1) * (0.55 + 0.45 * surf);

    // steering (less lock at speed)
    const steerIn = frozen ? 0 : input.left - input.right;
    const lock = THREE.MathUtils.lerp(0.62, 0.14, Math.min(1, Math.abs(fs) / 80));
    vehicle.steer += (steerIn * lock - vehicle.steer) * Math.min(1, dt * 8);
    const yaw = (fs / 2.6) * Math.tan(vehicle.steer) * (hand ? 1.4 : 1);
    vehicle.heading += yaw * dt + (vehicle.spin || 0) * dt;
    vehicle.spin = (vehicle.spin || 0) * Math.exp(-dt * 2.5);

    // project world velocity on the new axes -> natural drift
    fx = Math.sin(vehicle.heading); fz = Math.cos(vehicle.heading);
    const rx = Math.cos(vehicle.heading), rz = -Math.sin(vehicle.heading);
    fs = vehicle.vx * fx + vehicle.vz * fz;
    let lat = vehicle.vx * rx + vehicle.vz * rz;

    let longAcc = 0;
    if (up) longAcc += fs < maxV ? accel * (1 - Math.max(0, fs) / (maxV * 1.08)) : 0;
    if (down) longAcc -= fs > 0.5 ? 46 : fs > -14 ? accel * 0.6 : 0;
    if (hand) longAcc -= Math.sign(fs) * 12;
    if (!up && !down) longAcc -= Math.sign(fs) * Math.min(Math.abs(fs) / dt, 3.5 + (road ? 0 : 3));
    if (fs > maxV) longAcc -= (fs - maxV) * 1.6;
    longAcc -= fs * 0.05;
    if (frozen) { fs *= Math.exp(-dt * 6); lat *= Math.exp(-dt * 6); longAcc = 0; }
    fs += longAcc * dt;
    lat *= Math.exp(-(hand ? 1.3 : road ? 9 : 6.5) * (phys ? phys.grip : 1) * (vehicle.tyreGrip || 1) * dt);

    vehicle.vx = fx * fs + rx * lat;
    vehicle.vz = fz * fs + rz * lat;
    let nx = vehicle.x + vehicle.vx * dt, nz = vehicle.z + vehicle.vz * dt;

    // coastline: the sea is a wall unless you are on a causeway or bridge
    a.hitCd -= dt;
    if (!isLand(nx, nz) && !onRoad(nx, nz)) {
      const sp = Math.hypot(vehicle.vx, vehicle.vz);
      if (sp > 6 && a.hitCd <= 0) { vehicle.hits++; a.hitCd = 0.6; if (!vehicle.disabled) reportCollision({ kind: 'coast', impact: sp * 0.8 }); }
      vehicle.vx *= -0.25; vehicle.vz *= -0.25;
      nx = vehicle.x; nz = vehicle.z;
    }
    // obstacles (static scenery + live traffic): swept in short sub-steps so that neither high speed
    // nor a slow frame can tunnel through a wall; buildings and walls are oriented boxes, the rest circles.
    const near = [...collidersNear((vehicle.x + nx) / 2, (vehicle.z + nz) / 2)];
    const span = Math.hypot(nx - vehicle.x, nz - vehicle.z);
    if (span > 18) near.push(...collidersNear(nx, nz));
    for (const t of traffic) if (Math.abs(t.x - nx) < 8 + span && Math.abs(t.z - nz) < 8 + span) near.push({ x: t.x, z: t.z, r: t.r || 2.1, car: t });
    const steps = Math.max(1, Math.ceil(span / 0.7));
    const ox = vehicle.x, oz = vehicle.z;
    let px = ox, pz = oz, hit = null;
    for (let k = 1; k <= steps && !hit; k++) {
      px = ox + (nx - ox) * (k / steps); pz = oz + (nz - oz) * (k / steps);
      for (let pass = 0; pass < 2; pass++) {
        for (const c of near) {
          const res = pushOut(px, pz, c);
          if (!res) continue;
          px = res.x; pz = res.z;
          if (!hit || res.depth > hit.depth) hit = { ...res, c };
        }
      }
    }
    // still overlapping something (e.g. spawned or reset between attached houses): move to the nearest free spot
    if (near.some((c) => { const r = pushOut(px, pz, c); return r && r.depth > 0.25; })) {
      const free = (x, z) => near.every((c) => { const r = pushOut(x, z, c); return !r || r.depth < 0.05; });
      search: for (let rad = 1.5; rad <= 40; rad += 1.5) {
        for (let k = 0; k < 24; k++) {
          const a2 = (k / 24) * Math.PI * 2, tx = px + Math.cos(a2) * rad, tz = pz + Math.sin(a2) * rad;
          if (free(tx, tz) && (isLand(tx, tz) || onRoad(tx, tz))) { px = tx; pz = tz; vehicle.vx *= 0.2; vehicle.vz *= 0.2; break search; }
        }
        if (rad > 9 && near.length < 400) near.push(...collidersNear(px + 30, pz), ...collidersNear(px - 30, pz), ...collidersNear(px, pz + 30), ...collidersNear(px, pz - 30));
      }
    }
    nx = px; nz = pz;
    // hard world limit: never leave the map, whatever happens
    nx = Math.max(BOUNDS.minX + 5, Math.min(BOUNDS.minX + BOUNDS.w - 5, nx));
    nz = Math.max(BOUNDS.minZ + 5, Math.min(BOUNDS.minZ + BOUNDS.h - 5, nz));
    if (hit) {
      const ux = hit.ux, uz = hit.uz, c = hit.c;
      const vn = vehicle.vx * ux + vehicle.vz * uz;
      if (vn < 0) {
        if (-vn > 5 && a.hitCd <= 0) {
          vehicle.hits++; a.hitCd = 0.6;
          const other = c.car;
          const isNpc = other && !other.unit && !other.wreck && !other.fixed;
          const impact = -vn + (isNpc ? Math.max(0, (other.speed || 0) * 0.4) : 0);
          if (impact > 9) vehicle.spin = (Math.random() < 0.5 ? -1 : 1) * Math.min(2.5, impact * 0.06);
          if (!vehicle.disabled) reportCollision({ kind: isNpc ? 'vehicle' : 'static', impact, npc: isNpc ? other : null, x: hit.cx, z: hit.cz });
        }
        // bounce off the surface: remove the normal component (with a little restitution) and scrub speed
        vehicle.vx -= ux * vn * 1.35; vehicle.vz -= uz * vn * 1.35;
        vehicle.vx *= 0.7; vehicle.vz *= 0.7;
      }
    }
    // pedestrians: at speed the car cannot avoid them -> serious incident (paramedics dispatched)
    if (!vehicle.disabled && vehicle.kmh > 25) {
      for (const p of peds) {
        if (Math.abs(p.x - nx) > 2.4 || Math.abs(p.z - nz) > 2.4) continue;
        if (Math.hypot(p.x - nx, p.z - nz) < 1.9) {
          reportCollision({ kind: 'ped', ped: p, impact: Math.abs(fs), x: p.x, z: p.z });
          vehicle.vx *= 0.5; vehicle.vz *= 0.5;
          break;
        }
      }
    }
    // tyre marks when braking hard, sliding or drifting
    a.skid = (a.skid || 0) + dt;
    if (a.skid > 0.05 && Math.abs(fs) > 6 && (Math.abs(lat) > 3.2 || (down && fs > 10) || (hand && Math.abs(fs) > 7))) {
      a.skid = 0;
      [-0.88, 0.88].forEach((o) => addSkid(nx - fx * 1.42 + rx * o, nz - fz * 1.42 + rz * o, vehicle.heading));
    }
    const moved = Math.hypot(nx - vehicle.x, nz - vehicle.z);
    vehicle.x = nx; vehicle.z = nz;
    vehicle.speed = fs;
    vehicle.kmh = Math.abs(fs) * UNIT_TO_KMH;
    vehicle.gear = fs < -0.5 ? 'R' : Math.abs(fs) < 0.5 ? 'N' : String(Math.min(7, 1 + Math.floor(Math.abs(fs) / 12.5)));
    vehicle.rpm = Math.abs(fs) < 0.5 ? 0.12 : 0.25 + ((Math.abs(fs) % 12.5) / 12.5) * 0.7;
    vehicle.odometer += moved;

    // bookkeeping (throttled)
    a.gov += dt; a.km += moved;
    if (a.gov > 0.5) {
      a.gov = 0;
      if (isLand(vehicle.x, vehicle.z)) {
        vehicle.govIndex = govIndexAt(vehicle.x, vehicle.z);
        s.enterGov(GOVERNORATES[vehicle.govIndex].id);
      }
      s.noteSpeed(vehicle.kmh);
      if (a.km > 500) { s.addKm(a.km / 1000); a.km = 0; }
    }

    // ---- visuals
    const g = root.current;
    if (a.lastTp !== vehicle.teleportFlag) { a.lastTp = vehicle.teleportFlag; pitch.current = 0; roll.current = 0; }
    g.position.set(vehicle.x, 0, vehicle.z);
    g.rotation.set(0, vehicle.heading, 0);
    pitch.current += ((-longAcc * 0.0035) - pitch.current) * Math.min(1, dt * 6);
    roll.current += ((-lat * 0.012 - yaw * fs * 0.0016) - roll.current) * Math.min(1, dt * 6);
    body.current.rotation.x = THREE.MathUtils.clamp(pitch.current, -0.06, 0.06);
    body.current.rotation.z = THREE.MathUtils.clamp(roll.current, -0.07, 0.07);
    body.current.position.y = Math.sin(state.clock.elapsedTime * 30) * 0.004 * Math.min(1, vehicle.kmh / 100) * (road ? 0.4 : 2);
    spin.current += (fs * dt) / 0.37;
    wheelRefs.current.forEach((w) => { w.g.rotation.set(spin.current, w.front ? vehicle.steer : 0, 0, 'YXZ'); });
    if (lights.current) lights.current.color.set(down && fs > 1 ? '#ff4455' : '#b3000f');

    // keep the sun's shadow camera centred on the car
    const sun = state.scene.getObjectByName('sun');
    if (sun) {
      const sj = ride.active ? ride : subject();
      sun.position.set(sj.x + sun.userData.dir[0] * 140, sun.userData.dir[1] * 140, sj.z + sun.userData.dir[2] * 140);
      sun.target.position.set(sj.x, 0, sj.z);
      sun.target.updateMatrixWorld();
    }
  });

  return (
    <group ref={root}>
      {model && model !== 'gt' && MODELS[model] ? <FleetCar model={model} body={body} spinRef={spinOut} /> : <CarModel wheelRefs={wheelRefs} body={body} lights={lights} />}
    </group>
  );
}

export function resetToRoad() {
  let best = null, bd = Infinity;
  Object.values(ROAD_NODES).forEach(([x, z]) => { const d = Math.hypot(x - vehicle.x, z - vehicle.z); if (d < bd) { bd = d; best = [x, z]; } });
  return best;
}
