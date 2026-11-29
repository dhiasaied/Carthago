// 24 procedural specialty sculptures (one per governorate). Units ~ metres; base at y = 0, front faces +z.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// ---------------------------------------------------------------- helpers
const V2 = (a, b) => new THREE.Vector2(a, b);
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function noiseTex(size, amp, base = 128, rep = [4, 4]) {
  const t = canvasTex(size, size, (x, w, h) => {
    const img = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = base + (Math.random() - 0.5) * amp; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0); x.filter = 'blur(1px)'; x.drawImage(x.canvas, 0, 0);
  }, rep);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
const M = {
  std: (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...o }),
  phys: (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o }),
};
function Lathe({ pts, mat, seg = 48, ...p }) {
  const geo = useMemo(() => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg), []);
  return <mesh geometry={geo} material={mat} castShadow receiveShadow {...p} />;
}
// instanced set of identical geometry with per-item transform & colour
function Inst({ geo, mat, items }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    const d = new THREE.Object3D(), c = new THREE.Color();
    items.forEach((it, i) => {
      d.position.set(...it.p); d.rotation.set(...(it.r || [0, 0, 0])); d.scale.set(...(Array.isArray(it.s) ? it.s : [it.s ?? 1, it.s ?? 1, it.s ?? 1])); d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (it.c) m.setColorAt(i, c.set(it.c));
    });
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }, []);
  return <primitive object={mesh} />;
}
function leafGeo(len = 1, wid = 0.4, lobes = 0) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  if (lobes) {
    // vine leaf: palmate with lobes
    for (let i = 0; i <= lobes * 2; i++) {
      const a = Math.PI * 0.1 + (i / (lobes * 2)) * Math.PI * 0.8;
      const r = i % 2 ? len * 0.62 : len;
      s.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r);
    }
  } else {
    s.bezierCurveTo(wid, len * 0.25, wid * 0.8, len * 0.75, 0, len);
    s.bezierCurveTo(-wid * 0.8, len * 0.75, -wid, len * 0.25, 0, 0);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 8 });
  return g;
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const LEAF = '#3f7a35', DLEAF = '#2e5e2a', TERRA = '#b5653a', GOLD = '#d4a73a';

function Spin({ children, speed = 0.15, y = 0 }) {
  const g = useRef();
  useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * speed; });
  return <group ref={g} position-y={y}>{children}</group>;
}

// ---------------------------------------------------------------- sculptures
function Chechia() {
  const felt = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#b0101c', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ff5a5a'), sheenRoughness: 0.6, bumpMap: noiseTex(128, 60), bumpScale: 0.02 }), []);
  const silk = useMemo(() => M.std('#0e0e10', { roughness: 0.3, metalness: 0.2 }), []);
  const strands = useMemo(() => Array.from({ length: 46 }, (_, i) => { const a = (i / 46) * Math.PI * 2; return { p: [1.4 + Math.cos(a) * 0.35, 6.9 - 1.5, 0.9 + Math.sin(a) * 0.35], r: [Math.sin(a) * 0.15, 0, 0.35 + Math.cos(a) * 0.12], s: [1, 1, 1] }; }), []);
  return (
    <group scale={1.25}>
      <Lathe mat={felt} pts={[[0, 0], [3.2, 0], [3.25, 0.4], [3.55, 4.8], [3.6, 5.6], [3.45, 6.4], [2.6, 6.85], [1.2, 7.0], [0, 7.02]]} seg={64} />
      <mesh position={[0, 7.05, 0]} material={silk}><cylinderGeometry args={[0.35, 0.4, 0.25, 16]} /></mesh>
      <mesh position={[0.7, 6.95, 0.45]} rotation-z={-1.2} material={silk}><cylinderGeometry args={[0.08, 0.08, 1.6, 8]} /></mesh>
      <Inst geo={useMemo(() => new THREE.CylinderGeometry(0.04, 0.025, 3.2, 5), [])} mat={silk} items={strands} />
    </group>
  );
}

function Grapes() {
  const grape = useMemo(() => M.phys('#ffffff', { roughness: 0.25, clearcoat: 1 }), []);
  const items = useMemo(() => {
    const out = [];
    for (let y = 0; y < 11; y++) {
      const R = 2.6 * Math.sin(((y + 1) / 12) * Math.PI * 0.75) + 0.4;
      const n = Math.max(3, Math.round(R * 4.2));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + y * 0.6;
        out.push({ p: [Math.cos(a) * R * (0.7 + rnd() * 0.3), 9.6 - y * 0.78 + rnd() * 0.2, Math.sin(a) * R * (0.7 + rnd() * 0.3)], s: [0.62, 0.72, 0.62], c: ['#3f1546', '#552058', '#2f0f36', '#6a2a6a'][Math.floor(rnd() * 4)] });
      }
    }
    for (let k = 0; k < 10; k++) out.push({ p: [(rnd() - 0.5) * 1.6, 1.4 + rnd() * 6, (rnd() - 0.5) * 1.6], s: 0.6, c: '#45174b' });
    return out;
  }, []);
  const leaf = useMemo(() => leafGeo(3.2, 1.6, 3), []);
  const lm = useMemo(() => M.std('#4c8a3a', { side: THREE.DoubleSide, roughness: 0.55 }), []);
  const stem = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 9.6, 0), new THREE.Vector3(0.3, 10.6, 0.2), new THREE.Vector3(1.4, 11.2, 0), new THREE.Vector3(2.6, 10.9, -0.3)]), 24, 0.22, 8), []);
  const tendril = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => new THREE.Vector3(-0.5 - i * 0.07 + Math.cos(i * 0.6) * 0.4, 10.6 + i * 0.03, Math.sin(i * 0.6) * 0.4))), 60, 0.05, 6), []);
  return (
    <group>
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 16, 12), [])} mat={grape} items={items} />
      <mesh geometry={stem} material={M.std('#6b4a2f')} castShadow />
      <mesh geometry={tendril} material={M.std('#7a8a3a')} />
      {[[-0.4, 10.4, 0.3, 0.2, -0.6, 0.5], [1.8, 10.7, -0.2, -0.3, 0.8, -0.9], [0.6, 10.2, 1.2, 0.8, 0.2, 0.1]].map((t, i) => (
        <mesh key={i} geometry={leaf} material={lm} position={[t[0], t[1], t[2]]} rotation={[t[3], t[4], t[5]]} castShadow />
      ))}
    </group>
  );
}

function Pepper({ p, r, s = 1 }) {
  const geo = useMemo(() => new THREE.LatheGeometry([[0, 0], [0.22, 0.25], [0.36, 0.9], [0.42, 1.8], [0.38, 2.6], [0.2, 3.1], [0, 3.15]].map(([a, b]) => V2(a, b)), 14), []);
  return (
    <group position={p} rotation={r} scale={s}>
      <mesh geometry={geo} material={useMemo(() => M.phys('#c4121a', { clearcoat: 1, roughness: 0.2 }), [])} castShadow />
      <mesh position={[0, 3.25, 0]} material={useMemo(() => M.std('#3f7a35'), [])}><cylinderGeometry args={[0.24, 0.12, 0.35, 8]} /></mesh>
      <mesh position={[0.1, 3.6, 0]} rotation-z={-0.4} material={useMemo(() => M.std('#3f7a35'), [])}><cylinderGeometry args={[0.06, 0.08, 0.6, 6]} /></mesh>
    </group>
  );
}
function Harissa() {
  const terra = useMemo(() => M.std(TERRA, { roughness: 0.8, bumpMap: noiseTex(128, 50), bumpScale: 0.03 }), []);
  const glaze = useMemo(() => M.phys('#1f5fae', { roughness: 0.2 }), []);
  return (
    <group>
      <Lathe mat={terra} pts={[[0, 0], [1.6, 0], [2.4, 0.8], [3.0, 2.4], [2.9, 4.2], [2.2, 5.4], [1.7, 5.9], [1.75, 6.3], [1.95, 6.45], [1.85, 6.55], [0, 6.55]]} />
      <mesh position={[0, 3.4, 0]} material={glaze}><torusGeometry args={[3.0, 0.08, 8, 64]} /></mesh>
      <mesh position={[0, 4.1, 0]} material={glaze}><torusGeometry args={[2.82, 0.06, 8, 64]} /></mesh>
      <mesh position={[0, 6.4, 0]} scale={[1.7, 0.6, 1.7]} material={useMemo(() => M.phys('#8e0f12', { roughness: 0.4 }), [])}><sphereGeometry args={[1, 24, 12]} /></mesh>
      {Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return <Pepper key={i} p={[Math.cos(a) * 3.6, 0.1, Math.sin(a) * 3.6]} r={[Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55]} s={0.9 + (i % 3) * 0.15} />; })}
      {[[2.4, 3.2], [-2.8, -2.2], [-1, 3.6]].map(([x, z], i) => <mesh key={i} position={[x, 0.45, z]} scale={[0.5, 0.45, 0.5]} material={M.std('#f1ece0')}><sphereGeometry args={[1, 12, 10]} /></mesh>)}
    </group>
  );
}

function Zgougou() {
  const bowl = useMemo(() => M.phys('#f6f3ec', { roughness: 0.25 }), []);
  const band = useMemo(() => M.phys('#1f5fae'), []);
  const items = useMemo(() => {
    const out = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; out.push({ p: [Math.cos(a) * 3.1, 4.55, Math.sin(a) * 3.1], r: [0, -a, Math.PI / 2], s: [0.25, 0.45, 0.16], c: '#e6d2a8' }); }
    for (let k = 0; k < 6; k++) for (let i = 0; i < 7; i++) { const a = (k / 6) * Math.PI * 2; out.push({ p: [Math.cos(a) * (0.5 + i * 0.35), 4.6, Math.sin(a) * (0.5 + i * 0.35)], s: 0.13, c: ['#7fb24a', '#d8233a', '#c0c4ca'][i % 3] }); }
    return out;
  }, []);
  const seeds = useMemo(() => Array.from({ length: 160 }, () => { const a = rnd() * Math.PI * 2, r = 4.6 + rnd() * 1.6; return { p: [Math.cos(a) * r, 0.1 + rnd() * 0.25, Math.sin(a) * r], r: [rnd() * 3, rnd() * 3, 0], s: [0.09, 0.05, 0.06], c: '#2a1d14' }; }), []);
  const cone = useMemo(() => {
    const m = M.std('#7a4a26', { roughness: 0.9 });
    return m;
  }, []);
  return (
    <group>
      <Lathe mat={bowl} pts={[[0, 0], [1.6, 0], [1.7, 0.4], [3.6, 2.4], [4.1, 4.2], [4.2, 4.4], [4.0, 4.45], [0, 4.45]]} />
      <mesh position={[0, 2.9, 0]} material={band}><torusGeometry args={[3.85, 0.09, 8, 64]} /></mesh>
      <mesh position={[0, 4.3, 0]} material={M.std('#4a3324', { roughness: 0.5 })}><cylinderGeometry args={[3.95, 3.95, 0.2, 48]} /></mesh>
      <mesh position={[0, 4.45, 0]} material={M.phys('#f4efe2', { roughness: 0.4 })}><cylinderGeometry args={[3.5, 3.6, 0.12, 48]} /></mesh>
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])} mat={useMemo(() => M.phys('#ffffff'), [])} items={items} />
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 6, 4), [])} mat={useMemo(() => M.std('#ffffff'), [])} items={seeds} />
      {[[5.2, 1.5], [-5.4, -0.5], [1, -5.4]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, i, 0.15]}>
          {Array.from({ length: 7 }, (_, k) => <mesh key={k} position={[0, 0.3 + k * 0.38, 0]} material={cone} castShadow><cylinderGeometry args={[0.55 - k * 0.06, 0.65 - k * 0.06, 0.42, 10]} /></mesh>)}
        </group>
      ))}
    </group>
  );
}

function Orange() {
  const peel = useMemo(() => M.phys('#f08a12', { roughness: 0.45, clearcoat: 0.35, bumpMap: noiseTex(256, 120, 128, [6, 3]), bumpScale: 0.06 }), []);
  const leaf = useMemo(() => leafGeo(2.8, 1.1), []);
  const lm = useMemo(() => M.phys('#2f6b2a', { side: THREE.DoubleSide, clearcoat: 0.8, roughness: 0.3 }), []);
  const slice = useMemo(() => canvasTex(512, 512, (x, w) => {
    x.fillStyle = '#f7a01e'; x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, 7); x.fill();
    x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.46, 0, 7); x.fill();
    for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; x.fillStyle = i % 2 ? '#f7951a' : '#fbab2a'; x.beginPath(); x.moveTo(w / 2, w / 2); x.arc(w / 2, w / 2, w * 0.43, a + 0.03, a + (Math.PI * 2) / 11 - 0.03); x.fill(); }
    x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.05, 0, 7); x.fill();
  }), []);
  return (
    <group>
      <mesh position={[0, 4.1, 0]} scale={[1, 0.94, 1]} material={peel} castShadow><sphereGeometry args={[4.1, 64, 48]} /></mesh>
      <mesh position={[0, 8.0, 0]} material={M.std('#5d4a2a')}><cylinderGeometry args={[0.18, 0.3, 0.6, 8]} /></mesh>
      {[[0.3, 8.1, 0.2, -0.9, 0.3, -0.5], [-0.3, 8.1, -0.1, 0.9, -0.6, 0.6], [0.1, 8.2, -0.4, -0.5, 2.0, -0.9]].map((t, i) => (
        <mesh key={i} geometry={leaf} material={lm} position={[t[0], t[1], t[2]]} rotation={[t[3], t[4], t[5]]} castShadow />
      ))}
      <group position={[4.6, 0, 3.0]} rotation={[0, -0.6, 0]}>
        <mesh position={[0, 1.3, 0]} rotation-x={-Math.PI / 2 + 0.5} material={M.std('#ffffff', { map: slice })}><circleGeometry args={[1.5, 48]} /></mesh>
        <mesh position={[0, 1.3, -0.1]} rotation-x={0.5} material={peel}><sphereGeometry args={[1.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      </group>
    </group>
  );
}

function fishBody(len, h, w) {
  // fusiform body from a lathe along z
  const pts = [[0, -len / 2], [h * 0.35, -len * 0.42], [h * 0.48, -len * 0.2], [h * 0.5, 0], [h * 0.42, len * 0.22], [h * 0.22, len * 0.42], [0, len / 2]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), 32);
  g.rotateX(Math.PI / 2);
  g.scale(w / h, 1, 1);
  return g;
}
function Fin({ p, r, s, mat, fan = false }) {
  const geo = useMemo(() => {
    const sh = new THREE.Shape();
    if (fan) { sh.moveTo(0, 0); sh.lineTo(1.6, 1.4); sh.quadraticCurveTo(1.1, 0, 1.6, -1.4); sh.lineTo(0, 0); }
    else { sh.moveTo(0, 0); for (let i = 0; i <= 8; i++) sh.lineTo(i * 0.4, 0.9 + (i % 2) * 0.35 - i * 0.08); sh.lineTo(3.4, 0); }
    return new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false });
  }, []);
  return <mesh geometry={geo} material={mat} position={p} rotation={r} scale={s} castShadow />;
}
function scaleTex(base, back) {
  return canvasTex(512, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, back); g.addColorStop(0.55, base); g.addColorStop(1, '#f4f6f8');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.25)';
    for (let yy = 0; yy < h; yy += 12) for (let xx = (yy / 12) % 2 ? 0 : 8; xx < w; xx += 16) { x.beginPath(); x.arc(xx, yy, 9, 0, Math.PI); x.stroke(); }
  });
}
function Wave({ color = '#1f6fb2' }) {
  const geo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-5, 0); sh.lineTo(-5, 1.2);
    for (let i = 0; i <= 20; i++) { const x = -5 + i * 0.5; sh.lineTo(x, 1.2 + Math.sin(i * 0.9) * 0.6 + (i > 12 && i < 18 ? (i - 12) * 0.7 : 0) * (i < 17 ? 1 : 0.5)); }
    sh.lineTo(5, 0);
    return new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 3 }).translate(0, 0, -1.5);
  }, []);
  return (
    <group>
      <mesh geometry={geo} material={useMemo(() => M.phys(color, { roughness: 0.15, clearcoat: 1 }), [])} castShadow receiveShadow />
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[-4 + i, 1.9 + Math.sin(i * 1.8) * 0.5, (i % 3) - 1]} scale={[0.5, 0.25, 0.5]} material={M.std('#ffffff')}><sphereGeometry args={[1, 10, 8]} /></mesh>)}
    </group>
  );
}
function BizerteFish() {
  const body = useMemo(() => fishBody(9, 3.2, 1.3), []);
  const mat = useMemo(() => M.phys('#ffffff', { metalness: 0.7, roughness: 0.25, map: scaleTex('#b9c6d0', '#4b6a80') }), []);
  const fin = useMemo(() => M.phys('#8fa6b8', { side: THREE.DoubleSide, metalness: 0.5, roughness: 0.3 }), []);
  return (
    <group>
      <Wave />
      <group position={[0, 5.4, 0]} rotation={[-0.55, 0.4, 0.1]}>
        <mesh geometry={body} material={mat} castShadow />
        <Fin fan mat={fin} p={[0, 0, -4.3]} r={[0, Math.PI / 2, 0]} s={[1.5, 1.5, 1]} />
        <Fin mat={fin} p={[0.03, 1.3, -2.2]} r={[0, -Math.PI / 2, 0]} s={[1.3, 1, 1]} />
        <mesh position={[0.6, 0.35, 3.2]} material={M.phys('#111')}><sphereGeometry args={[0.3, 12, 10]} /></mesh>
        <mesh position={[-0.6, 0.35, 3.2]} material={M.phys('#111')}><sphereGeometry args={[0.3, 12, 10]} /></mesh>
      </group>
    </group>
  );
}
function MonastirFish() {
  const body = useMemo(() => fishBody(4.2, 1.1, 0.6), []);
  const mat = useMemo(() => M.phys('#ffffff', { metalness: 0.9, roughness: 0.18, map: scaleTex('#e2b84a', '#1f5fae') }), []);
  const col = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.9, 1.6, 8, 24, 20);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = y * 0.6; const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a) + Math.sin(y) * 0.3, y, x * Math.sin(a) + z * Math.cos(a)); }
    g.computeVertexNormals(); g.translate(0, 4, 0);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={col} material={useMemo(() => M.phys('#2f86c6', { clearcoat: 1, roughness: 0.15 }), [])} castShadow />
      {Array.from({ length: 5 }, (_, i) => {
        const a = i * 1.3, y = 2.2 + i * 1.55, r = 2.6;
        return (
          <group key={i} position={[Math.cos(a) * r, y, Math.sin(a) * r]} rotation={[0.25, -a, 0.2]}>
            <mesh geometry={body} material={mat} castShadow />
            <mesh position={[0, 0, -2.2]} rotation-y={Math.PI / 2} material={mat}><coneGeometry args={[0.6, 1.0, 3]} /></mesh>
          </group>
        );
      })}
      <mesh position={[0, 8.3, 0]} scale={[1.6, 0.6, 1.6]} material={M.std('#ffffff')}><sphereGeometry args={[1, 16, 10]} /></mesh>
    </group>
  );
}

function Wheat() {
  const stalks = useMemo(() => Array.from({ length: 23 }, (_, i) => { const a = (i / 23) * Math.PI * 2 + rnd(); const lean = 0.12 + rnd() * 0.12; return { a, lean, h: 8 + rnd() * 2.2 }; }), []);
  const gold = useMemo(() => M.phys('#d9a94a', { metalness: 0.35, roughness: 0.35 }), []);
  const grains = useMemo(() => {
    const out = [], awns = [];
    stalks.forEach((s) => {
      const tx = Math.cos(s.a) * Math.sin(s.lean) * s.h, tz = Math.sin(s.a) * Math.sin(s.lean) * s.h, ty = Math.cos(s.lean) * s.h;
      for (let k = 0; k < 16; k++) {
        const side = k % 2 ? 1 : -1, y = ty + k * 0.17;
        out.push({ p: [tx + Math.cos(s.a + side) * 0.13, y, tz + Math.sin(s.a + side) * 0.13], r: [side * 0.4, s.a, 0], s: [0.11, 0.2, 0.09] });
        awns.push({ p: [tx + Math.cos(s.a + side) * 0.25, y + 0.5, tz + Math.sin(s.a + side) * 0.25], r: [side * 0.35, s.a, side * 0.25], s: 1 });
      }
    });
    return { out, awns };
  }, []);
  return (
    <group>
      {stalks.map((s, i) => (
        <group key={i} rotation={[Math.sin(s.a) * s.lean, 0, -Math.cos(s.a) * s.lean]}>
          <mesh position={[0, s.h / 2, 0]} material={gold} castShadow><cylinderGeometry args={[0.05, 0.08, s.h, 6]} /></mesh>
        </group>
      ))}
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 8, 6), [])} mat={gold} items={grains.out} />
      <Inst geo={useMemo(() => new THREE.CylinderGeometry(0.01, 0.015, 1.2, 3), [])} mat={gold} items={grains.awns} />
      <mesh position={[0, 3.4, 0]} rotation-x={Math.PI / 2} material={M.phys('#b3121f')}><torusGeometry args={[0.95, 0.16, 10, 32]} /></mesh>
      <mesh position={[0.9, 3.0, 0.4]} rotation={[0.3, 0, 0.6]} material={M.phys('#b3121f', { side: THREE.DoubleSide })}><planeGeometry args={[0.5, 1.6]} /></mesh>
    </group>
  );
}

function CorkOak() {
  const bark = useMemo(() => M.std('#6e6255', { roughness: 1, bumpMap: noiseTex(256, 160, 128, [3, 3]), bumpScale: 0.12 }), []);
  const stripped = useMemo(() => M.std('#8f3a1c', { roughness: 0.85, bumpMap: noiseTex(128, 40), bumpScale: 0.03 }), []);
  const crown = useMemo(() => M.std('#2f4d26', { roughness: 0.9, flatShading: true }), []);
  return (
    <group>
      <Lathe mat={stripped} pts={[[0, 0], [1.4, 0], [1.2, 1.0], [1.0, 3.2], [0, 3.2]]} seg={20} />
      <Lathe mat={bark} pts={[[0, 3.1], [1.15, 3.1], [1.0, 4.5], [0.9, 6.0], [0, 6.0]]} seg={20} />
      {[[-0.6, 0.7, 0.2], [0.7, 0.6, -0.5], [0.2, 0.9, 1.1], [-0.3, 0.5, -1.2]].map(([x, h, z], i) => (
        <group key={i} position={[0, 5.6, 0]} rotation={[z * 0.6, i * 1.6, x * 1.2]}>
          <mesh position={[0, 1.6, 0]} material={bark} castShadow><cylinderGeometry args={[0.35, 0.6, 3.4, 10]} /></mesh>
        </group>
      ))}
      {[[0, 10, 0, 3.4], [2.6, 9.2, 1, 2.4], [-2.6, 9.3, -0.6, 2.5], [0.8, 9.0, -2.6, 2.2], [-1, 9.1, 2.4, 2.2], [1.8, 10.6, -1.2, 1.9]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} material={crown} castShadow><icosahedronGeometry args={[r, 1]} /></mesh>
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[3.4, 0.25 + i * 0.36, 2.2]} rotation={[0, 0.3, Math.PI / 2]} material={i % 2 ? bark : stripped} castShadow>
          <cylinderGeometry args={[1.1, 1.1, 2.4, 16, 1, true, 0, Math.PI * 0.7]} />
        </mesh>
      ))}
    </group>
  );
}

function Kaak() {
  const dough = useMemo(() => M.phys('#c98a3e', { roughness: 0.55, clearcoat: 0.3, bumpMap: noiseTex(128, 70, 128, [8, 2]), bumpScale: 0.04 }), []);
  const strand = (ph) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 120 }, (_, i) => { const a = (i / 120) * Math.PI * 2; const w = a * 10 + ph; return new THREE.Vector3(Math.cos(a) * (3.4 + Math.cos(w) * 0.35), Math.sin(a) * (3.4 + Math.cos(w) * 0.35), Math.sin(w) * 0.35); }), true), 240, 0.55, 12, true);
  const g1 = useMemo(() => strand(0), []), g2 = useMemo(() => strand(Math.PI), []);
  const sesame = useMemo(() => Array.from({ length: 260 }, () => { const a = rnd() * Math.PI * 2, b = rnd() * Math.PI * 2; const R = 3.4 + Math.cos(b) * 0.85; return { p: [Math.cos(a) * R, Math.sin(a) * R + 4.2, Math.sin(b) * 0.85], r: [rnd() * 3, rnd() * 3, 0], s: [0.07, 0.12, 0.05], c: '#f3e6c4' }; }), []);
  return (
    <group>
      <group position-y={4.2}>
        <mesh geometry={g1} material={dough} castShadow />
        <mesh geometry={g2} material={dough} castShadow />
      </group>
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 6, 4), [])} mat={useMemo(() => M.std('#ffffff'), [])} items={sesame} />
      {[[-3.6, 2.4], [3.4, 2.8], [0.4, 3.6]].map(([x, z], i) => <mesh key={i} position={[x, 0.3, z]} rotation-x={Math.PI / 2} material={dough}><torusGeometry args={[0.9, 0.28, 10, 24]} /></mesh>)}
    </group>
  );
}

function OliveBranch({ p, r, s = 1, olive = '#3b2a3f' }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.6, 1.4, 0.2), new THREE.Vector3(0.4, 2.8, -0.1), new THREE.Vector3(1.2, 4.0, 0.1)]), []);
  const tube = useMemo(() => new THREE.TubeGeometry(curve, 20, 0.08, 6), []);
  const leaves = useMemo(() => Array.from({ length: 18 }, (_, i) => { const t = 0.12 + (i / 18) * 0.86; const q = curve.getPoint(t); const side = i % 2 ? 1 : -1; return { p: [q.x, q.y, q.z], r: [0.4 * side, i, side * 1.0], s: 1 }; }), []);
  const olives = useMemo(() => Array.from({ length: 7 }, (_, i) => { const q = curve.getPoint(0.25 + i * 0.1); return { p: [q.x + 0.18, q.y - 0.12, q.z + 0.12], s: [0.16, 0.22, 0.16] }; }), []);
  return (
    <group position={p} rotation={r} scale={s}>
      <mesh geometry={tube} material={M.std('#6b5a3a')} />
      <Inst geo={useMemo(() => leafGeo(0.9, 0.16), [])} mat={useMemo(() => M.std('#6f8a4e', { side: THREE.DoubleSide }), [])} items={leaves} />
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])} mat={useMemo(() => M.phys(olive), [])} items={olives} />
    </group>
  );
}
function Amphora() {
  const clay = useMemo(() => M.std('#b86f43', { roughness: 0.85, bumpMap: noiseTex(128, 50), bumpScale: 0.03 }), []);
  return (
    <group>
      <Lathe mat={clay} pts={[[0, 0], [0.5, 0], [0.9, 0.6], [2.4, 3.2], [2.6, 5.2], [2.0, 7.0], [0.9, 8.0], [0.75, 9.4], [1.0, 9.6], [0.9, 9.75], [0, 9.75]]} />
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.3, 8.2, 0]} rotation-z={s * 0.3} material={clay}><torusGeometry args={[0.8, 0.16, 8, 20, Math.PI * 1.2]} /></mesh>)}
      <mesh position={[0, 5.2, 0]} material={M.std('#3a2416')}><torusGeometry args={[2.58, 0.06, 6, 64]} /></mesh>
      {Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return <OliveBranch key={i} p={[Math.cos(a) * 2.8, 0, Math.sin(a) * 2.8]} r={[0, -a, -0.25]} s={1.2} olive={i % 2 ? '#3b2a3f' : '#6f7a2a'} />; })}
    </group>
  );
}

function Bsissa() {
  const wood = useMemo(() => M.std('#7a4a26', { roughness: 0.6, bumpMap: noiseTex(256, 90, 128, [1, 8]), bumpScale: 0.02 }), []);
  const flour = useMemo(() => M.std('#b88a55', { roughness: 1, bumpMap: noiseTex(128, 120), bumpScale: 0.05 }), []);
  const oil = useMemo(() => M.phys('#c9a420', { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }), []);
  return (
    <group>
      <Lathe mat={wood} pts={[[0, 0], [1.6, 0], [1.7, 0.6], [4.2, 2.2], [4.8, 3.6], [4.6, 3.75], [0, 3.75]]} />
      <mesh position={[0, 3.55, 0]} scale={[4.4, 1.6, 4.4]} material={flour} castShadow><sphereGeometry args={[1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <mesh position={[0, 5.15, 0]} rotation-x={Math.PI / 2} material={oil}><torusGeometry args={[0.6, 0.08, 6, 32]} /></mesh>
      <mesh position={[0, 4.6, 0]} rotation-x={Math.PI / 2 - 0.4} material={oil}><torusGeometry args={[2.0, 0.07, 6, 48]} /></mesh>
      <group position={[2.4, 4.6, 1.2]} rotation={[0.3, 0.5, -0.9]}>
        <mesh material={wood}><cylinderGeometry args={[0.15, 0.2, 5, 10]} /></mesh>
        <mesh position={[0, -2.7, 0]} scale={[1, 0.4, 1]} material={wood}><sphereGeometry args={[0.6, 16, 10]} /></mesh>
      </group>
      {[[5.8, 1.6, '#e2c27a'], [-5.6, 0.8, '#d6c08f'], [1.2, -5.8, '#5a7a3a'], [-2.8, 5.0, '#f4efe4']].map(([x, z, c], i) => (
        <group key={i} position={[x, 0, z]}>
          <Lathe mat={M.std(TERRA)} pts={[[0, 0], [0.9, 0], [1.2, 0.8], [1.0, 1.4], [0, 1.4]]} seg={24} />
          <mesh position={[0, 1.35, 0]} scale={[1, 0.45, 1]} material={M.std(c, { roughness: 1 })}><sphereGeometry args={[1.0, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        </group>
      ))}
    </group>
  );
}

function SilkEmbroidery() {
  const art = useMemo(() => canvasTex(768, 1024, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a0f3c'); g.addColorStop(1, '#2e0a2e');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#e8c35a'; x.fillStyle = '#e8c35a'; x.lineWidth = 6;
    x.strokeRect(30, 30, w - 60, h - 60); x.lineWidth = 2; x.strokeRect(50, 50, w - 100, h - 100);
    // gold-thread motifs: diamonds, fish and floral rosettes typical of Mahdia bridal silk
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) {
      const cx = 140 + c * 165, cy = 160 + r * 150;
      x.save(); x.translate(cx, cy);
      if ((r + c) % 2) { for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.beginPath(); x.ellipse(0, -28, 9, 26, 0, 0, 7); x.fill(); } x.fillStyle = '#d0141e'; x.beginPath(); x.arc(0, 0, 10, 0, 7); x.fill(); x.fillStyle = '#e8c35a'; }
      else { x.beginPath(); x.moveTo(-40, 0); x.quadraticCurveTo(0, -30, 30, 0); x.quadraticCurveTo(0, 30, -40, 0); x.fill(); x.beginPath(); x.moveTo(28, 0); x.lineTo(50, -18); x.lineTo(50, 18); x.fill(); x.fillStyle = '#2e0a2e'; x.beginPath(); x.arc(14, -4, 4, 0, 7); x.fill(); x.fillStyle = '#e8c35a'; }
      x.restore();
    }
    x.fillStyle = '#c0c4ca';
    for (let i = 0; i < 900; i++) x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }), []);
  const silk = useMemo(() => new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color('#ffd9a0'), side: THREE.DoubleSide }), []);
  const wood = useMemo(() => M.std('#6b3f22', { roughness: 0.5 }), []);
  const spools = ['#d0141e', '#e8c35a', '#1f5fae', '#2c7a55', '#7a2f8a', '#f2f2f2'];
  return (
    <group>
      <mesh position={[0, 5.6, 0]} material={silk} castShadow><planeGeometry args={[6, 8, 1, 1]} /></mesh>
      {[-3.25, 3.25].map((x) => <mesh key={x} position={[x, 5.2, 0]} material={wood} castShadow><boxGeometry args={[0.45, 10.4, 0.45]} /></mesh>)}
      <mesh position={[0, 10.2, 0]} rotation-z={Math.PI / 2} material={wood}><cylinderGeometry args={[0.3, 0.3, 7.4, 12]} /></mesh>
      <mesh position={[0, 1.4, 0]} rotation-z={Math.PI / 2} material={wood}><cylinderGeometry args={[0.3, 0.3, 7.4, 12]} /></mesh>
      {/* flowing silk drape */}
      <mesh position={[4.4, 2.4, 1.4]} rotation={[0.2, -0.8, 0.3]} material={useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#c4163a', sheen: 1, sheenColor: new THREE.Color('#ff9aa8'), roughness: 0.3, side: THREE.DoubleSide }), [])}>
        <cylinderGeometry args={[1.4, 2.2, 4.4, 24, 1, true, 0, Math.PI * 1.2]} />
      </mesh>
      {spools.map((c, i) => <mesh key={i} position={[-4.6 + (i % 3) * 0.9, 0.5 + Math.floor(i / 3) * 1.05, 2.2]} material={M.phys(c, { roughness: 0.3 })} castShadow><cylinderGeometry args={[0.4, 0.4, 1, 16]} /></mesh>)}
    </group>
  );
}

function Makroudh() {
  const top = useMemo(() => canvasTex(512, 512, (x, w) => {
    x.fillStyle = '#c47a2c'; x.fillRect(0, 0, w, w);
    x.strokeStyle = '#8f4f17'; x.lineWidth = 6;
    for (let i = -w; i < w * 2; i += 40) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + w, w); x.stroke(); x.beginPath(); x.moveTo(i, w); x.lineTo(i + w, 0); x.stroke(); }
    x.fillStyle = 'rgba(255,220,150,0.25)'; for (let i = 0; i < 400; i++) x.fillRect(Math.random() * w, Math.random() * w, 3, 3);
  }), []);
  const dough = useMemo(() => M.phys('#ffffff', { map: top, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }), []);
  const date = useMemo(() => M.std('#3e2214', { roughness: 0.7 }), []);
  const diamond = (sx, sz, th) => { const s = new THREE.Shape(); s.moveTo(0, sz); s.lineTo(sx, 0); s.lineTo(0, -sz); s.lineTo(-sx, 0); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 4 }); };
  const big = useMemo(() => diamond(4.2, 2.6, 0.7), []), filling = useMemo(() => diamond(4.0, 2.45, 0.45), []);
  return (
    <group>
      <group position={[0, 3.1, -0.4]} rotation={[-0.62, 0, 0]}>
        <mesh geometry={big} material={dough} position-z={-1.15} castShadow />
        <mesh geometry={filling} material={date} position-z={-0.2} />
        <mesh geometry={big} material={dough} position-z={0.45} castShadow />
      </group>
      <mesh position={[0, 0.2, 0]} material={M.phys('#f4f1e8')}><cylinderGeometry args={[4.8, 4.2, 0.4, 48]} /></mesh>
      <mesh position={[0, 0.42, 0]} material={M.phys('#d9a030', { transparent: true, opacity: 0.8, roughness: 0.05 })}><cylinderGeometry args={[4.3, 4.3, 0.05, 48]} /></mesh>
      {[[-3.2, 2.6, 0.4], [3.0, 2.8, -0.5], [0.4, -3.4, 1.1]].map(([x, z, a], i) => <mesh key={i} geometry={big} material={dough} position={[x, 0.5, z]} rotation={[-Math.PI / 2, 0, a]} scale={0.22} castShadow />)}
    </group>
  );
}

function Alfa() {
  const blades = useMemo(() => Array.from({ length: 340 }, () => { const a = rnd() * Math.PI * 2, r = rnd() * 1.4; const lean = 0.15 + rnd() * 0.6; return { p: [Math.cos(a) * r - 2.4, 0, Math.sin(a) * r], r: [Math.sin(a) * lean, rnd() * 3, -Math.cos(a) * lean], s: [1, 0.7 + rnd() * 0.6, 1] }; }), []);
  const blade = useMemo(() => new THREE.ConeGeometry(0.04, 7.5, 3).translate(0, 3.75, 0), []);
  const weave = useMemo(() => canvasTex(256, 256, (x, w) => {
    x.fillStyle = '#c9a86a'; x.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 16) for (let xx = 0; xx < w; xx += 16) { x.fillStyle = ((xx + y) / 16) % 2 ? '#b8934f' : '#dcc188'; x.fillRect(xx, y, 15, 15); x.strokeStyle = 'rgba(80,55,25,0.4)'; x.strokeRect(xx, y, 15, 15); }
    x.fillStyle = '#9b2a1c'; x.fillRect(0, w * 0.45, w, 14); x.fillStyle = '#1f5f8e'; x.fillRect(0, w * 0.55, w, 8);
  }, [3, 2]), []);
  const wm = useMemo(() => M.std('#ffffff', { map: weave, roughness: 0.9, side: THREE.DoubleSide }), []);
  return (
    <group>
      <Inst geo={blade} mat={useMemo(() => M.std('#9aa25a', { roughness: 0.8 }), [])} items={blades} />
      <group position={[2.2, 0, 0]}>
        <Lathe mat={wm} pts={[[0, 0], [1.8, 0], [2.6, 1.4], [3.0, 3.6], [3.1, 4.2], [0, 4.2]]} />
        {[-1, 1].map((s) => <mesh key={s} position={[s * 2.2, 4.8, 0]} rotation-z={s * 0.4} material={wm}><torusGeometry args={[0.9, 0.12, 8, 20, Math.PI]} /></mesh>)}
      </group>
      <mesh position={[0.4, 0.5, 3.4]} rotation-z={Math.PI / 2} material={wm} castShadow><cylinderGeometry args={[0.55, 0.55, 5, 20]} /></mesh>
    </group>
  );
}

function Pomegranate() {
  const skin = useMemo(() => M.phys('#9b1b30', { roughness: 0.3, clearcoat: 0.8, bumpMap: noiseTex(128, 40), bumpScale: 0.02 }), []);
  const arils = useMemo(() => Array.from({ length: 220 }, () => { const u = rnd(), v = rnd() * Math.PI; const r = 1.9 * Math.cbrt(rnd()); return { p: [Math.cos(u * Math.PI * 2) * Math.sin(v) * r, Math.abs(Math.cos(v)) * r * 0.2 + 0.1, Math.sin(u * Math.PI * 2) * Math.sin(v) * r], s: [0.2, 0.26, 0.2] }; }), []);
  const leaf = useMemo(() => leafGeo(2.4, 0.7), []);
  return (
    <group>
      <mesh position={[0, 4.0, 0]} scale={[1, 0.96, 1]} material={skin} castShadow><sphereGeometry args={[3.9, 64, 40]} /></mesh>
      {Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 0.55, 8.05, Math.sin(a) * 0.55]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]} material={skin}><coneGeometry args={[0.28, 1.1, 6]} /></mesh>; })}
      <mesh position={[0, 7.8, 0]} material={skin}><cylinderGeometry args={[0.7, 0.9, 0.6, 16]} /></mesh>
      {[[1, 7.6, 0.6, -1, 0.4, -0.6], [-1, 7.7, -0.2, 1, -0.4, 0.6]].map((t, i) => <mesh key={i} geometry={leaf} material={M.phys('#2f6b2a', { side: THREE.DoubleSide })} position={[t[0], t[1], t[2]]} rotation={[t[3], t[4], t[5]]} />)}
      <group position={[4.4, 0.05, 2.6]} rotation-y={-0.7}>
        <mesh material={M.std('#f3e3c4')}><sphereGeometry args={[2.1, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /></mesh>
        <mesh rotation-x={Math.PI} material={skin}><sphereGeometry args={[2.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])} mat={useMemo(() => M.phys('#c4102e', { transmission: 0.3, roughness: 0.1, clearcoat: 1 }), [])} items={arils} />
      </group>
    </group>
  );
}

function OilJar() {
  const clay = useMemo(() => M.std('#a8603a', { roughness: 0.85, bumpMap: noiseTex(128, 60), bumpScale: 0.04 }), []);
  const oil = useMemo(() => M.phys('#c9a420', { roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.9, metalness: 0.2 }), []);
  const stone = useMemo(() => M.std('#8d877c', { roughness: 1, bumpMap: noiseTex(128, 90), bumpScale: 0.06 }), []);
  return (
    <group>
      {/* the traditional millstone of the olive press */}
      <mesh position={[0, 0.9, 0]} material={stone} receiveShadow><cylinderGeometry args={[4.4, 4.6, 1.8, 40]} /></mesh>
      <mesh position={[-2.4, 3.1, -1.2]} rotation-x={Math.PI / 2} material={stone} castShadow><cylinderGeometry args={[1.5, 1.5, 0.9, 32]} /></mesh>
      <group position={[0.6, 1.8, 0.3]} rotation-z={-0.42}>
        <Lathe mat={clay} pts={[[0, 0], [1.4, 0], [3.0, 1.8], [3.4, 4.0], [2.8, 6.0], [1.4, 7.0], [1.25, 7.6], [1.6, 7.8], [0, 7.8]]} />
        <mesh position={[0, 7.6, 0]} material={oil}><cylinderGeometry args={[1.25, 1.25, 0.15, 24]} /></mesh>
      </group>
      {/* golden oil pouring out into a pool */}
      <mesh position={[4.0, 5.2, 0.3]} rotation-z={0.25} material={oil}><cylinderGeometry args={[0.45, 0.25, 6.4, 16]} /></mesh>
      <mesh position={[4.3, 1.85, 0.3]} scale={[2.2, 0.08, 2.2]} material={oil}><sphereGeometry args={[1, 24, 8]} /></mesh>
      {Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return <OliveBranch key={i} p={[Math.cos(a) * 4.6, 1.8, Math.sin(a) * 4.6]} r={[0, -a, -0.3]} s={1.35} olive={i % 2 ? '#2b1d2e' : '#556b22'} />; })}
    </group>
  );
}

function Carpet() {
  const art = useMemo(() => canvasTex(640, 1024, (x, w, h) => {
    x.fillStyle = '#a3161a'; x.fillRect(0, 0, w, h);
    const band = (y, hh, c) => { x.fillStyle = c; x.fillRect(0, y, w, hh); };
    band(30, 26, '#1f3f7a'); band(h - 56, 26, '#1f3f7a'); band(70, 14, '#e8b33a'); band(h - 84, 14, '#e8b33a');
    // central column of diamonds with combs, camels and palms (Gafsa mergoum motifs)
    for (let i = 0; i < 6; i++) {
      const cy = 170 + i * 130;
      x.fillStyle = i % 2 ? '#f2e6c8' : '#e8b33a';
      x.beginPath(); x.moveTo(w / 2, cy - 55); x.lineTo(w / 2 + 120, cy); x.lineTo(w / 2, cy + 55); x.lineTo(w / 2 - 120, cy); x.fill();
      x.fillStyle = '#1f3f7a'; x.beginPath(); x.moveTo(w / 2, cy - 28); x.lineTo(w / 2 + 60, cy); x.lineTo(w / 2, cy + 28); x.lineTo(w / 2 - 60, cy); x.fill();
      x.fillStyle = '#a3161a'; x.fillRect(w / 2 - 8, cy - 8, 16, 16);
      // side figures
      x.fillStyle = '#f2e6c8';
      [70, w - 120].forEach((sx, k) => {
        if ((i + k) % 2) { x.fillRect(sx, cy - 6, 50, 16); x.fillRect(sx + 6, cy + 10, 6, 22); x.fillRect(sx + 36, cy + 10, 6, 22); x.fillRect(sx + 18, cy - 22, 16, 16); x.fillRect(sx + 44, cy - 26, 8, 30); }
        else { x.fillRect(sx + 22, cy - 30, 6, 60); for (let f = 0; f < 5; f++) { x.save(); x.translate(sx + 25, cy - 30); x.rotate(-1.2 + f * 0.6); x.fillRect(0, -3, 34, 6); x.restore(); } }
      });
    }
    for (let i = 0; i < 2000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }), []);
  const rug = useMemo(() => M.std('#ffffff', { map: art, roughness: 1, side: THREE.DoubleSide }), []);
  const wood = useMemo(() => M.std('#5a3a22', { roughness: 0.7 }), []);
  const fringes = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ p: [-3.3 + i * 0.112, 0.95, 0], s: 1 })), []);
  return (
    <group>
      <mesh position={[0, 6, 0]} material={rug} castShadow><planeGeometry args={[6.8, 10.2, 1, 1]} /></mesh>
      {[-3.8, 3.8].map((x) => <mesh key={x} position={[x, 5.6, 0]} material={wood} castShadow><boxGeometry args={[0.5, 11.6, 0.5]} /></mesh>)}
      <mesh position={[0, 11.3, 0]} rotation-z={Math.PI / 2} material={wood}><cylinderGeometry args={[0.32, 0.32, 8.2, 12]} /></mesh>
      <Inst geo={useMemo(() => new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4), [])} mat={useMemo(() => M.std('#efe6cf'), [])} items={fringes} />
      <mesh position={[3.2, 0.7, 3.0]} rotation={[0, 0.4, Math.PI / 2]} material={rug} castShadow><cylinderGeometry args={[0.7, 0.7, 5, 24]} /></mesh>
    </group>
  );
}

function DatePalm({ h = 11, dates = '#c9852a', golden = false, lean = 0, p = [0, 0, 0] }) {
  const trunk = useMemo(() => canvasTex(128, 512, (x, w, hh) => {
    x.fillStyle = '#7a5a3a'; x.fillRect(0, 0, w, hh);
    x.strokeStyle = '#5a4028'; x.lineWidth = 4;
    for (let y = 0; y < hh; y += 24) for (let xx = 0; xx < w; xx += 32) { x.beginPath(); x.moveTo(xx, y + 12); x.lineTo(xx + 16, y); x.lineTo(xx + 32, y + 12); x.stroke(); }
  }, [2, 4]), []);
  const tm = useMemo(() => M.std('#ffffff', { map: trunk, roughness: 1 }), []);
  const frond = useMemo(() => { const g = new THREE.ConeGeometry(0.6, 6.5, 4).translate(0, 3.25, 0); g.scale(1, 1, 0.3); return g; }, []);
  const fronds = useMemo(() => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; const down = i % 2 ? 1.6 : 1.05; return { p: [0, h, 0], r: [Math.sin(a) * down, 0, -Math.cos(a) * down], s: 1 }; }), []);
  const fruit = useMemo(() => {
    const out = [];
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + 0.3;
      for (let k = 0; k < 46; k++) {
        const t = k / 46;
        out.push({ p: [Math.cos(a) * (1.0 + t * 0.5) + (rnd() - 0.5) * 0.6, h - 0.8 - t * 2.4, Math.sin(a) * (1.0 + t * 0.5) + (rnd() - 0.5) * 0.6], r: [rnd(), rnd(), 0], s: [0.16, 0.3, 0.16] });
      }
    }
    return out;
  }, []);
  const dm = useMemo(() => (golden ? M.phys(dates, { transmission: 0.35, roughness: 0.15, clearcoat: 1, emissive: new THREE.Color('#5a3200'), emissiveIntensity: 0.3 }) : M.phys(dates, { roughness: 0.3, clearcoat: 0.6 })), []);
  return (
    <group position={p} rotation-z={lean}>
      <mesh position={[0, h / 2, 0]} material={tm} castShadow><cylinderGeometry args={[0.45, 0.65, h, 14]} /></mesh>
      <Inst geo={frond} mat={useMemo(() => M.std('#4d8a3a', { side: THREE.DoubleSide, roughness: 0.7 }), [])} items={fronds} />
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 10, 8), [])} mat={dm} items={fruit} />
    </group>
  );
}
function Tozeur() {
  return (
    <group>
      <DatePalm h={12} dates="#e7b54a" golden />
      <group position={[3.4, 0, 2.6]}>
        <Lathe mat={useMemo(() => M.std('#c9a86a', { roughness: 0.9 }), [])} pts={[[0, 0], [1.2, 0], [1.7, 1.1], [1.8, 1.4], [0, 1.4]]} seg={28} />
        <mesh position={[0, 1.45, 0]} scale={[1.6, 0.5, 1.6]} material={useMemo(() => M.phys('#e2a83c', { transmission: 0.3, roughness: 0.15 }), [])}><sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      </group>
    </group>
  );
}
function Kebili() {
  return (
    <group>
      <mesh position={[0, -0.6, 0]} scale={[5.6, 1.8, 4.6]} material={useMemo(() => M.std('#d9965a', { roughness: 1 }), [])} receiveShadow><sphereGeometry args={[1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <DatePalm h={12.5} dates="#6b2a14" p={[0, 0.8, -0.6]} />
      <DatePalm h={9} dates="#7a3418" lean={0.18} p={[-2.6, 0.5, 1.2]} />
      <DatePalm h={7} dates="#5a2412" lean={-0.22} p={[2.8, 0.4, 1.0]} />
    </group>
  );
}

function Henna() {
  const art = useMemo(() => canvasTex(512, 512, (x, w) => {
    x.fillStyle = '#e8b892'; x.fillRect(0, 0, w, w);
    x.strokeStyle = '#8a3a16'; x.fillStyle = '#8a3a16'; x.lineWidth = 4;
    for (let r = 0; r < 5; r++) { x.beginPath(); x.arc(w / 2, w * 0.62, 30 + r * 34, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); }
    for (let i = 0; i < 12; i++) { const a = Math.PI + (i / 11) * Math.PI; x.beginPath(); x.ellipse(w / 2 + Math.cos(a) * 190, w * 0.62 + Math.sin(a) * 190, 8, 20, a, 0, 7); x.fill(); }
    for (let i = 0; i < 5; i++) { const cx = 70 + i * 92; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(cx, 80 + k * 26, 6, 0, 7); x.stroke(); } }
    x.beginPath(); x.arc(w / 2, w * 0.62, 26, 0, 7); x.fill();
  }), []);
  const skin = useMemo(() => M.phys('#ffffff', { map: art, roughness: 0.55, clearcoat: 0.2 }), []);
  const copper = useMemo(() => M.phys('#b4683a', { metalness: 0.85, roughness: 0.3 }), []);
  const leaf = useMemo(() => leafGeo(0.8, 0.28), []);
  const leaves = useMemo(() => Array.from({ length: 70 }, () => { const a = rnd() * Math.PI * 2, r = 4.2 + rnd() * 1.6; return { p: [Math.cos(a) * r, 0.1 + rnd() * 0.6, Math.sin(a) * r], r: [-1.3 + rnd() * 0.6, rnd() * 6, 0], s: 1.2 }; }), []);
  return (
    <group>
      {/* the decorated hand rising from the bowl */}
      <group position={[0, 2.4, 0]}>
        <mesh position={[0, 2.6, 0]} scale={[1.9, 2.6, 0.75]} material={skin} castShadow><sphereGeometry args={[1, 32, 24]} /></mesh>
        <mesh position={[0, 0.6, 0]} material={skin}><cylinderGeometry args={[0.85, 0.95, 2.4, 20]} /></mesh>
        {[[-1.15, 5.9, 2.2, 0.12], [-0.4, 6.4, 2.7, 0.04], [0.4, 6.3, 2.6, -0.04], [1.1, 5.8, 2.1, -0.14]].map(([x, y, l, rz], i) => (
          <mesh key={i} position={[x, y, 0]} rotation-z={rz} material={skin} castShadow><capsuleGeometry args={[0.33, l, 6, 12]} /></mesh>
        ))}
        <mesh position={[2.0, 3.2, 0.2]} rotation-z={-0.9} material={skin} castShadow><capsuleGeometry args={[0.38, 1.9, 6, 12]} /></mesh>
      </group>
      <Lathe mat={copper} pts={[[0, 0], [1.6, 0], [3.2, 1.2], [3.6, 2.6], [3.4, 2.7], [0, 2.7]]} />
      <mesh position={[0, 2.5, 0]} material={M.std('#5e6b2a', { roughness: 1 })}><cylinderGeometry args={[3.3, 3.3, 0.2, 40]} /></mesh>
      <Inst geo={leaf} mat={useMemo(() => M.std('#4f7a2a', { side: THREE.DoubleSide }), [])} items={leaves} />
    </group>
  );
}

function GuellalaJar() {
  const art = useMemo(() => canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#3a2418'; x.strokeStyle = '#3a2418'; x.lineWidth = 6;
    const zig = (y, amp, step) => { x.beginPath(); for (let i = 0; i <= w; i += step) x.lineTo(i, y + ((i / step) % 2 ? amp : -amp)); x.stroke(); };
    zig(70, 18, 40); zig(440, 18, 40);
    for (let i = 0; i < w; i += 64) { x.beginPath(); x.moveTo(i, 260); x.lineTo(i + 32, 200); x.lineTo(i + 64, 260); x.closePath(); x.fill(); x.beginPath(); x.moveTo(i + 32, 270); x.lineTo(i + 64, 330); x.lineTo(i, 330); x.closePath(); x.fill(); }
    x.fillStyle = '#9a3a1c'; for (let i = 0; i < w; i += 32) { x.beginPath(); x.arc(i + 16, 150, 6, 0, 7); x.fill(); x.beginPath(); x.arc(i, 380, 6, 0, 7); x.fill(); }
    x.fillRect(0, 110, w, 8); x.fillRect(0, 395, w, 8);
  }), []);
  const clay = useMemo(() => M.std('#ffffff', { map: art, roughness: 0.8 }), []);
  const plain = useMemo(() => M.std('#d8c8a4', { roughness: 0.85 }), []);
  return (
    <group>
      <Lathe mat={clay} pts={[[0, 0], [1.6, 0], [2.4, 0.6], [3.7, 3.0], [3.9, 5.0], [3.2, 7.2], [1.8, 8.6], [1.5, 9.6], [1.9, 9.9], [1.8, 10.0], [0, 10.0]]} seg={64} />
      {[-1, 1].map((s) => <mesh key={s} position={[s * 2.6, 8.4, 0]} rotation-z={s * 0.4} material={plain}><torusGeometry args={[0.9, 0.2, 10, 20, Math.PI * 1.1]} /></mesh>)}
      {[[4.8, 2.0, 0.55], [-4.6, 2.6, 0.45], [2.0, -4.6, 0.5]].map(([x, z, s], i) => (
        <group key={i} position={[x, 0, z]} scale={s}>
          <Lathe mat={i === 1 ? clay : plain} pts={[[0, 0], [1.4, 0], [2.6, 2.2], [2.4, 4.6], [1.2, 6.0], [1.4, 6.6], [0, 6.6]]} seg={32} />
        </group>
      ))}
    </group>
  );
}

function Pastries() {
  const brass = useMemo(() => M.phys('#c9a04a', { metalness: 0.9, roughness: 0.25 }), []);
  const ghraiba = useMemo(() => M.std('#ead7b0', { roughness: 0.9, bumpMap: noiseTex(64, 60), bumpScale: 0.02 }), []);
  const fried = useMemo(() => M.phys('#b8641e', { roughness: 0.3, clearcoat: 1 }), []);
  const tiers = [[4.2, 0.8], [3.2, 3.4], [2.1, 5.8]];
  const domes = useMemo(() => {
    const out = [], almonds = [];
    tiers.forEach(([R, y], ti) => {
      const n = Math.round(R * 3);
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const r = R - 0.7; out.push({ p: [Math.cos(a) * r, y + 0.2, Math.sin(a) * r], s: [0.55, 0.42, 0.55] }); almonds.push({ p: [Math.cos(a) * r, y + 0.65, Math.sin(a) * r], r: [0, a, 0], s: [0.12, 0.06, 0.22] }); }
      if (ti === 2) out.push({ p: [0, y + 0.2, 0], s: [0.8, 0.6, 0.8] });
    });
    return { out, almonds };
  }, []);
  return (
    <group>
      {tiers.map(([R, y], i) => (
        <group key={i}>
          <mesh position={[0, y, 0]} material={brass} castShadow receiveShadow><cylinderGeometry args={[R, R * 0.96, 0.2, 48]} /></mesh>
          <mesh position={[0, y - (i ? 1.25 : 0.4), 0]} material={brass}><cylinderGeometry args={[0.25, 0.35, i ? 2.4 : 0.8, 12]} /></mesh>
        </group>
      ))}
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), [])} mat={ghraiba} items={domes.out} />
      <Inst geo={useMemo(() => new THREE.SphereGeometry(1, 8, 6), [])} mat={useMemo(() => M.std('#f2ead8'), [])} items={domes.almonds} />
      {Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.3; return <mesh key={i} position={[Math.cos(a) * 1.7, 3.75, Math.sin(a) * 1.7]} rotation={[Math.PI / 2, 0, a]} material={fried}><torusKnotGeometry args={[0.45, 0.14, 48, 8, 2, 3]} /></mesh>; })}
      <mesh position={[0, 7.0, 0]} material={fried}><torusKnotGeometry args={[0.6, 0.18, 64, 10, 2, 3]} /></mesh>
    </group>
  );
}

function Rose({ p, r, s = 1, color = '#d81b4a' }) {
  const petal = useMemo(() => new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 0.9, 0, Math.PI * 0.6), []);
  const pm = useMemo(() => M.phys(color, { side: THREE.DoubleSide, roughness: 0.4, sheen: 1, sheenColor: new THREE.Color('#ffb0c8') }), [color]);
  const items = useMemo(() => {
    const out = [];
    for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + ring * 0.6; const rr = 0.15 + ring * 0.18; out.push({ p: [Math.cos(a) * rr, 0.1 + ring * -0.06, Math.sin(a) * rr], r: [0.2 + ring * 0.25, -a, 0], s: [0.45 + ring * 0.12, 0.55 + ring * 0.1, 0.45 + ring * 0.12] }); }
    return out;
  }, []);
  return (
    <group position={p} rotation={r} scale={s}>
      <Inst geo={petal} mat={pm} items={items} />
      <mesh position={[0, -1.6, 0]} material={M.std('#3f6a2a')}><cylinderGeometry args={[0.05, 0.06, 3.2, 6]} /></mesh>
    </group>
  );
}
function RoseWater() {
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#cfe6f2', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), []);
  const liquid = useMemo(() => M.phys('#f28bb0', { transparent: true, opacity: 0.75, roughness: 0.1 }), []);
  const silver = useMemo(() => M.phys('#d9dde3', { metalness: 1, roughness: 0.15 }), []);
  return (
    <group>
      {/* traditional mrach sprinkler bottle in silver over a glass carafe of rose water */}
      <Lathe mat={glass} pts={[[0, 0], [1.6, 0], [2.6, 1.2], [2.8, 3.0], [2.0, 4.6], [0.8, 5.6], [0.6, 8.6], [0.75, 8.8], [0, 8.8]]} seg={48} />
      <Lathe mat={liquid} pts={[[0, 0.1], [1.5, 0.1], [2.45, 1.2], [2.6, 3.0], [1.9, 4.4], [0, 4.4]]} seg={48} />
      <Lathe mat={silver} pts={[[0, 8.6], [0.85, 8.6], [0.95, 9.2], [0.5, 9.8], [0.25, 11.6], [0.45, 11.9], [0, 12.2]]} seg={32} />
      <mesh position={[0, 0.06, 0]} material={silver}><cylinderGeometry args={[1.75, 1.85, 0.12, 48]} /></mesh>
      {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const r = 3.3 + (i % 2) * 0.6; return <Rose key={i} p={[Math.cos(a) * r, 1.0 + (i % 3) * 0.35, Math.sin(a) * r]} r={[Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]} s={0.55 + (i % 3) * 0.12} color={['#d81b4a', '#f06292', '#c2185b', '#f8bbd0'][i % 4]} />; })}
    </group>
  );
}

export const SCULPTURES = {
  tunis: Chechia, ariana: Grapes, benarous: Harissa, manouba: Zgougou, nabeul: Orange, bizerte: BizerteFish,
  beja: Wheat, jendouba: CorkOak, kef: Kaak, siliana: Amphora, sousse: Bsissa, monastir: MonastirFish,
  mahdia: SilkEmbroidery, kairouan: Makroudh, kasserine: Alfa, sidibouzid: Pomegranate, sfax: OilJar, gafsa: Carpet,
  tozeur: Tozeur, kebili: Kebili, gabes: Henna, medenine: GuellalaJar, tataouine: Pastries, zaghouan: RoseWater,
};
export { Spin };
