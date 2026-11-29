// The player character, built from the reference portrait: a stylised young man with a large rounded
// head, tan skin, big ears, thick dark eyebrows, glossy oval eyes, a button nose and a small smile,
// a black curly quiff, a bright green hoodie with a lavender hood lining and bottom band, grey
// drawstrings with pink tips, dark jeans and white trainers. Animated walk/run; barber styles apply.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const C = {
  skin: '#d9a07a', ear: '#d98c70', nose: '#e0886a', hair: '#1b1716', brow: '#231d1b', eye: '#0c0c0e',
  hoodie: '#5fd65a', hoodieShade: '#4cc04a', lilac: '#d49be3', lilacDark: '#b979cc', string: '#4a4a52', tip: '#e58bd2',
  jeans: '#2c3548', shoe: '#f2f2ee', sole: '#c9c9c4', mouth: '#5a2a22',
};
const M = {};
const mat = (k, o = {}) => (M[k] ||= new THREE.MeshStandardMaterial({ color: C[k], roughness: o.r ?? 0.6, metalness: 0 }));

// hair lumps for the reference quiff (local to the head centre)
const QUIFF = [
  [0, 0.15, 0.02, 0.13, 0.08, 0.14], [0.06, 0.17, 0.07, 0.09, 0.07, 0.08], [-0.06, 0.17, 0.06, 0.09, 0.07, 0.08],
  [0.02, 0.2, 0.0, 0.1, 0.07, 0.1], [-0.08, 0.13, -0.05, 0.08, 0.08, 0.1], [0.09, 0.13, -0.04, 0.08, 0.08, 0.1],
  [0, 0.13, -0.1, 0.13, 0.09, 0.08], [0.13, 0.06, -0.02, 0.05, 0.09, 0.1], [-0.13, 0.06, -0.02, 0.05, 0.09, 0.1],
  [0.03, 0.18, 0.12, 0.07, 0.05, 0.06],
];
function Hair({ style }) {
  if (style === 'buzz') return <mesh position={[0, 0.03, -0.01]} scale={[1.02, 1.0, 1.02]} material={mat('hair', { r: 0.9 })}><sphereGeometry args={[0.19, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5]} /></mesh>;
  const lumps = style === 'fade' ? QUIFF.filter((l) => Math.abs(l[0]) < 0.1) : style === 'classic' ? QUIFF.map((l) => [l[0], l[1] - 0.02, l[2], l[3], l[4] * 0.8, l[5]]) : style === 'long' ? QUIFF.map((l) => [l[0] * 1.08, l[1], l[2], l[3] * 1.2, l[4] * 1.2, l[5] * 1.2]) : QUIFF;
  return (
    <group>
      <mesh position={[0, 0.02, -0.01]} scale={[1.03, 1.0, 1.04]} material={mat('hair', { r: 0.85 })}><sphereGeometry args={[0.19, 20, 14, 0, Math.PI * 2, 0, Math.PI * (style === 'fade' ? 0.42 : 0.5)]} /></mesh>
      {lumps.map(([x, y, z, sx, sy, sz], i) => <mesh key={i} position={[x, y, z]} scale={[sx, sy, sz]} material={mat('hair', { r: 0.7 })} castShadow><sphereGeometry args={[1, 12, 10]} /></mesh>)}
    </group>
  );
}
function Beard({ style }) {
  if (style === 'clean' || !style) return null;
  if (style === 'stubble') return <mesh position={[0, -0.05, 0.02]} scale={[1, 0.8, 1]}><sphereGeometry args={[0.188, 18, 12, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.55, Math.PI * 0.35]} /><meshStandardMaterial color={C.hair} transparent opacity={0.3} side={THREE.DoubleSide} /></mesh>;
  const big = style === 'full';
  return <mesh position={[0, big ? -0.11 : -0.12, 0.1]} scale={big ? [0.15, 0.1, 0.1] : [0.11, 0.06, 0.08]} material={mat('hair', { r: 0.95 })}><sphereGeometry args={[1, 14, 10]} /></mesh>;
}

export default function Avatar({ c, look = {} }) {
  const g = useRef(), legL = useRef(), legR = useRef(), armL = useRef(), armR = useRef(), body = useRef(), head = useRef();
  const smile = useMemo(() => new THREE.TorusGeometry(0.04, 0.007, 6, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1), []);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.visible = !!c.visible;
    if (!c.visible) return;
    g.current.position.set(c.x, 0, c.z);
    g.current.rotation.y = c.h;
    const sp = Math.abs(c.speed || 0), walking = c.mode === 'walk' || sp > 0.3;
    t.current += dt * (walking ? 3.2 + sp * 1.1 : 1);
    const sw = walking ? Math.sin(t.current) * Math.min(0.75, 0.35 + sp * 0.08) : 0;
    legL.current.rotation.x = sw; legR.current.rotation.x = -sw;
    armL.current.rotation.x = -sw * 0.9; armR.current.rotation.x = sw * 0.9;
    body.current.position.y = walking ? Math.abs(Math.sin(t.current)) * 0.035 : Math.sin(t.current * 1.6) * 0.006;
    head.current.rotation.z = walking ? Math.sin(t.current) * 0.03 : 0;
  });
  return (
    <group ref={g} visible={false}>
      <group ref={body}>
        {/* legs (jeans) and trainers */}
        {[[legL, 0.1], [legR, -0.1]].map(([r, x]) => (
          <group key={x} ref={r} position={[x, 0.8, 0]}>
            <mesh position={[0, -0.36, 0]} material={mat('jeans', { r: 0.8 })} castShadow><capsuleGeometry args={[0.075, 0.56, 4, 10]} /></mesh>
            <mesh position={[0, -0.76, 0.04]} material={mat('shoe', { r: 0.5 })} castShadow><boxGeometry args={[0.13, 0.09, 0.27]} /></mesh>
            <mesh position={[0, -0.795, 0.04]} material={mat('sole')}><boxGeometry args={[0.14, 0.025, 0.28]} /></mesh>
          </group>
        ))}
        {/* hoodie: body, lavender bottom band, hood lining round the neck, drawstrings */}
        <mesh position={[0, 1.06, 0]} scale={[1, 1, 0.75]} material={mat('hoodie', { r: 0.75 })} castShadow><capsuleGeometry args={[0.2, 0.32, 6, 16]} /></mesh>
        <mesh position={[0, 0.84, 0]} scale={[1, 1, 0.76]} material={mat('lilac', { r: 0.75 })}><cylinderGeometry args={[0.205, 0.2, 0.12, 20]} /></mesh>
        <mesh position={[0, 1.33, -0.01]} rotation-x={Math.PI / 2} scale={[1.15, 0.9, 1]} material={mat('lilac')}><torusGeometry args={[0.1, 0.045, 10, 24]} /></mesh>
        <mesh position={[0, 1.31, -0.07]} rotation-x={-0.5} material={mat('lilacDark')}><boxGeometry args={[0.24, 0.12, 0.05]} /></mesh>
        {[-0.045, 0.045].map((x) => (
          <group key={x} position={[x, 1.29, 0.135]}>
            <mesh position={[0, -0.08, 0]} material={mat('string')}><cylinderGeometry args={[0.007, 0.007, 0.16, 6]} /></mesh>
            <mesh position={[0, -0.17, 0]} material={mat('tip')}><cylinderGeometry args={[0.009, 0.009, 0.03, 6]} /></mesh>
          </group>
        ))}
        {/* arms: green sleeves, lavender cuffs, hands */}
        {[[armL, 0.27], [armR, -0.27]].map(([r, x]) => (
          <group key={x} ref={r} position={[x, 1.25, 0]}>
            <mesh position={[0, -0.22, 0]} rotation-z={x > 0 ? 0.08 : -0.08} material={mat('hoodie', { r: 0.75 })} castShadow><capsuleGeometry args={[0.07, 0.36, 4, 10]} /></mesh>
            <mesh position={[x > 0 ? 0.035 : -0.035, -0.47, 0]} material={mat('lilac')}><cylinderGeometry args={[0.068, 0.068, 0.05, 12]} /></mesh>
            <mesh position={[x > 0 ? 0.04 : -0.04, -0.54, 0]} material={mat('skin', { r: 0.55 })}><sphereGeometry args={[0.06, 12, 10]} /></mesh>
          </group>
        ))}
        {/* neck and head */}
        <mesh position={[0, 1.37, 0]} material={mat('skin')}><cylinderGeometry args={[0.06, 0.065, 0.1, 12]} /></mesh>
        <group ref={head} position={[0, 1.6, 0]} scale={1.15}>
          <mesh scale={[0.19, 0.21, 0.185]} material={mat('skin', { r: 0.5 })} castShadow><sphereGeometry args={[1, 28, 22]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * 0.19, -0.01, -0.01]} scale={[0.03, 0.06, 0.045]} material={mat('ear')}><sphereGeometry args={[1, 12, 10]} /></mesh>)}
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.07, 0.065, 0.168]} rotation={[0.15, 0, s * -0.12]} material={mat('brow', { r: 0.9 })}><capsuleGeometry args={[0.014, 0.06, 4, 8]} /></mesh>
              <mesh position={[s * 0.065, 0.005, 0.172]} scale={[0.026, 0.037, 0.016]} material={mat('eye', { r: 0.15 })}><sphereGeometry args={[1, 14, 10]} /></mesh>
              <mesh position={[s * 0.065 + 0.008, 0.017, 0.186]} material={mat('shoe', { r: 0.1 })}><sphereGeometry args={[0.006, 6, 6]} /></mesh>
            </group>
          ))}
          <mesh position={[0, -0.035, 0.19]} scale={[0.032, 0.026, 0.03]} material={mat('nose', { r: 0.45 })}><sphereGeometry args={[1, 12, 10]} /></mesh>
          <mesh geometry={smile} position={[0, -0.085, 0.172]} material={mat('mouth')} />
          <Hair style={look.hair} />
          <Beard style={look.beard} />
        </group>
      </group>
    </group>
  );
}
