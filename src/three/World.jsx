import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LAND, BOUNDS, GOV_SHAPES } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { ROADS, ROAD_WIDTH } from '../data/roads.js';
import { noiseTexture, waterNormals, asphaltTexture } from './textures.js';

// Ground palette taken from Tunisian landscapes: green Tell in the north, dry olive-and-wheat Sahel,
// ochre steppe in the centre, orange sand in the south.
const BIOME = { north: [118, 142, 82], coast: [176, 168, 120], steppe: [190, 166, 116], desert: [221, 172, 112], oasis: [206, 166, 108] };
const FIELDS = {
  north: ['#86a456', '#9cb25e', '#c9b26a', '#a5835c', '#6f8f47', '#b7a35d'],
  coast: ['#a9a266', '#c9b26a', '#9a8a5a', '#8f9a62', '#b8a06a'],
  steppe: ['#bfa36d', '#a98e5c', '#c9b27a', '#9a9a66'],
};
function rnd(seed) { let x = seed; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

function paintGround() {
  const W = 1536, H = Math.round((1536 * BOUNDS.h) / BOUNDS.w);
  const R = rnd(42);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const px = (x) => ((x - BOUNDS.minX) / BOUNDS.w) * W;
  const pz = (z) => ((z - BOUNDS.minZ) / BOUNDS.h) * H;
  const path = (ring) => { ctx.beginPath(); ring.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)))); ctx.closePath(); };
  ctx.fillStyle = '#d8c79a'; ctx.fillRect(0, 0, W, H);
  // north -> south gradient tint mixed with each governorate's biome
  GOV_SHAPES.forEach((s, i) => {
    const g = GOVERNORATES[i];
    const [r, gr, b] = BIOME[g.biome];
    const j = ((i * 37) % 11) - 5;
    ctx.fillStyle = `rgb(${r + j},${gr + j},${b + j})`;
    s.polys.forEach((poly) => { path(poly[0]); ctx.fill(); });
  });
  // agricultural patchwork: wheat, green fields, ploughed earth and olive groves (clipped per governorate)
  GOV_SHAPES.forEach((sh, i) => {
    const g = GOVERNORATES[i];
    const pal = FIELDS[g.biome];
    if (!pal) return;
    sh.polys.forEach((poly) => {
      ctx.save(); path(poly[0]); ctx.clip();
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      poly[0].forEach(([x, z]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); });
      const n = Math.min(2400, ((maxX - minX) * (maxZ - minZ)) / 900);
      for (let k = 0; k < n; k++) {
        const cx = px(minX + R() * (maxX - minX)), cy = pz(minZ + R() * (maxZ - minZ));
        const w = 4 + R() * 12, h = 3 + R() * 9, rot = (R() - 0.5) * 0.9;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
        ctx.globalAlpha = 0.55 + R() * 0.35;
        const col = pal[Math.floor(R() * pal.length)];
        ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2, w, h);
        if (col === '#8f9a62' || col === '#9a9a66' || col === '#6f8f47') {
          // olive grove: rows of dark dots
          ctx.fillStyle = 'rgba(60,75,35,0.55)';
          for (let yy = -h / 2 + 0.8; yy < h / 2; yy += 1.6) for (let xx = -w / 2 + 0.8; xx < w / 2; xx += 1.6) ctx.fillRect(xx, yy, 0.8, 0.8);
        }
        ctx.restore();
      }
      ctx.restore();
    });
  });
  ctx.globalAlpha = 1;
  // speckle texture
  for (let i = 0; i < 60000; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '60,70,30' : '255,240,200'},${Math.random() * 0.12})`;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  // governorate borders (subtle)
  ctx.strokeStyle = 'rgba(60,40,20,0.22)'; ctx.lineWidth = 1.2;
  GOV_SHAPES.forEach((s) => s.polys.forEach((poly) => { path(poly[0]); ctx.stroke(); }));
  // beaches
  ctx.strokeStyle = '#ead9b0'; ctx.lineWidth = 5;
  LAND.forEach((r) => { path(r); ctx.stroke(); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function Ground() {
  const { geo, mat } = useMemo(() => {
    const shapes = LAND.map((ring) => new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
    const geo = new THREE.ShapeGeometry(shapes, 6);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - BOUNDS.minX) / BOUNDS.w;
      uv[i * 2 + 1] = 1 - (pos.getZ(i) - BOUNDS.minZ) / BOUNDS.h;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const detail = noiseTexture();
    const mat = new THREE.MeshStandardMaterial({ map: paintGround(), roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: detail };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D detailMap;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 duv = vMapUv * vec2(420.0, 887.0);\nfloat dn = texture2D(detailMap, duv).r * 0.6 + texture2D(detailMap, duv * 0.13).r * 0.4;\ndiffuseColor.rgb *= 0.78 + dn * 0.42;');
    };
    return { geo, mat };
  }, []);
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

// Land mask blurred outward -> turquoise shallows along the coast, deep Mediterranean blue offshore.
function shallowMask() {
  const M = 700;
  const b = { x: BOUNDS.minX - M, z: BOUNDS.minZ - M, w: BOUNDS.w + 2 * M, h: BOUNDS.h + 2 * M };
  const W = 768, H = Math.round((768 * b.h) / b.w);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const path = (ring) => { ctx.beginPath(); ring.forEach(([x, z], i) => { const X = ((x - b.x) / b.w) * W, Y = ((z - b.z) / b.h) * H; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); };
  ctx.fillStyle = '#fff';
  [24, 10, 4].forEach((blur) => { ctx.filter = `blur(${blur}px)`; LAND.forEach((r) => { path(r); ctx.fill(); }); });
  ctx.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return { tex: t, b };
}

function Sea() {
  const mat = useMemo(() => {
    const n = waterNormals();
    n.repeat.set(2200, 2200);
    const { tex, b } = shallowMask();
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.25, normalMap: n, normalScale: new THREE.Vector2(0.2, 0.2) });
    m.userData.time = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMask = { value: tex };
      sh.uniforms.uB = { value: new THREE.Vector4(b.x, b.z, b.w, b.h) };
      sh.uniforms.uTime = m.userData.time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSeaW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSeaW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMask; uniform vec4 uB; uniform float uTime; varying vec3 vSeaW;')
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 muv = (vSeaW.xz - uB.xy) / uB.zw;
float sh = (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) ? 0.0 : texture2D(uMask, muv).r;
vec3 deep = vec3(0.02, 0.18, 0.34);
vec3 mid = vec3(0.03, 0.42, 0.58);
vec3 shallow = vec3(0.16, 0.74, 0.74);
vec3 seaC = mix(deep, mid, smoothstep(0.0, 0.35, sh));
seaC = mix(seaC, shallow, smoothstep(0.35, 0.8, sh));
float foam = smoothstep(0.86, 0.97, sh) * (0.55 + 0.45 * sin(uTime * 1.6 + vSeaW.x * 0.08 + vSeaW.z * 0.05));
seaC = mix(seaC, vec3(0.93, 0.97, 0.98), foam * 0.75);
diffuseColor.rgb = seaC;`);
    };
    return m;
  }, []);
  useFrame((_, dt) => {
    mat.userData.time.value += dt;
    mat.normalMap.offset.x += dt * 0.0016; mat.normalMap.offset.y += dt * 0.001;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.35, 0]} material={mat} receiveShadow>
      <planeGeometry args={[40000, 40000]} />
    </mesh>
  );
}

function Roads() {
  const { geo, mat } = useMemo(() => {
    const pos = [], uv = [], idx = [];
    const hw = ROAD_WIDTH / 2;
    ROADS.forEach((r) => {
      const pts = r.pts;
      let v = 0;
      const base = pos.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
        const nx = -dz / L, nz = dx / L;
        if (i > 0) v += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) / 40;
        pos.push(p[0] + nx * hw, 0.06, p[1] + nz * hw, p[0] - nx * hw, 0.06, p[1] - nz * hw);
        uv.push(0, v, 1, v);
        if (i > 0) {
          const k = base + (i - 1) * 2;
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    return { geo, mat };
  }, []);
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

export default function World() {
  return (
    <group>
      <Ground />
      <Sea />
      <Roads />
    </group>
  );
}
