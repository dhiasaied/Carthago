import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { decorCell, DECOR_CELL } from '../game/world.js';
import { vehicle } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';

function palmCrown() {
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const g = new THREE.ConeGeometry(0.45, 4.4, 4).translate(0, 2.2, 0).scale(1, 1, 0.35);
    g.rotateZ(1.15); g.rotateY(Math.PI - a);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

const TYPES = {
  oliveTrunk: { geo: new THREE.CylinderGeometry(0.22, 0.3, 1.8, 6).translate(0, 0.9, 0), color: '#6b4a2f', cap: 4200 },
  oliveCrown: { geo: new THREE.IcosahedronGeometry(1.6, 1).scale(1, 0.75, 1).translate(0, 2.6, 0), color: '#6f8a4e', cap: 4200 },
  palmTrunk: { geo: new THREE.CylinderGeometry(0.22, 0.32, 9, 6).translate(0, 4.5, 0), color: '#7a5a3a', cap: 2000 },
  palmCrown: { geo: palmCrown().translate(0, 8.8, 0), color: '#4f8a3c', cap: 2000 },
  cypress: { geo: new THREE.ConeGeometry(1.1, 8, 7).translate(0, 4, 0), color: '#2f5a33', cap: 2200 },
  bush: { geo: new THREE.IcosahedronGeometry(0.9, 0).scale(1.2, 0.7, 1.2).translate(0, 0.4, 0), color: '#7d8b4a', cap: 2600 },
  rock: { geo: new THREE.DodecahedronGeometry(1, 0).scale(1.3, 0.8, 1).translate(0, 0.3, 0), color: '#9c8b72', cap: 1800 },
  dune: { geo: new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(2.8, 0.26, 1), color: '#e2a868', cap: 900 },
};
const BIND = { olive: ['oliveTrunk', 'oliveCrown'], palm: ['palmTrunk', 'palmCrown'], cypress: ['cypress'], bush: ['bush'], rock: ['rock'], dune: ['dune'] };

export default function Decor() {
  const quality = useGame((s) => s.settings.quality);
  const R = quality === 'low' ? 260 : quality === 'medium' ? 360 : 460;
  const meshes = useMemo(() => {
    const out = {};
    Object.entries(TYPES).forEach(([k, t]) => {
      const m = new THREE.InstancedMesh(t.geo, new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.9, flatShading: true }), t.cap);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(t.cap * 3).fill(1), 3);
      m.count = 0; m.frustumCulled = false;
      m.castShadow = k !== 'dune'; m.receiveShadow = true;
      out[k] = m;
    });
    return out;
  }, []);
  const last = useRef({ x: 1e9, z: 1e9 });
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    if (Math.hypot(vehicle.x - last.current.x, vehicle.z - last.current.z) < 30) return;
    last.current = { x: vehicle.x, z: vehicle.z };
    const counts = Object.fromEntries(Object.keys(TYPES).map((k) => [k, 0]));
    const ci = Math.floor(vehicle.x / DECOR_CELL), cj = Math.floor(vehicle.z / DECOR_CELL);
    const n = Math.ceil(R / DECOR_CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      if (a * a + b * b > n * n) continue;
      for (const d of decorCell(ci + a, cj + b)) {
        for (const k of BIND[d.t]) {
          const m = meshes[k];
          if (counts[k] >= TYPES[k].cap) continue;
          dummy.position.set(d.x, d.t === 'dune' ? -0.3 : 0, d.z);
          dummy.rotation.set(0, d.ry, 0);
          dummy.scale.setScalar(d.s);
          if (k === 'palmTrunk' || k === 'palmCrown') dummy.scale.set(d.s, d.s * 1.1, d.s);
          dummy.updateMatrix();
          m.setMatrixAt(counts[k], dummy.matrix);
          const v = ((d.x * 13.37 + d.z * 7.1) % 1 + 1) % 1;
          m.setColorAt(counts[k], color.set(TYPES[k].color).offsetHSL(0, 0, (v - 0.5) * 0.12));
          counts[k]++;
        }
      }
    }
    Object.entries(meshes).forEach(([k, m]) => {
      m.count = counts[k];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  });
  return <group>{Object.entries(meshes).map(([k, m]) => <primitive key={k} object={m} />)}</group>;
}
