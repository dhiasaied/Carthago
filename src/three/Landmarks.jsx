import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDMARKS } from './landmarks.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { vehicle } from '../game/vehicleState.js';
import { labelTexture } from './textures.js';
import { useLang } from '../i18n/core.js';
import { PLACES } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { facadeMaterial, atlasMaterial, shopSignCanvas } from './facades.js';
import { useGame } from '../store/useGame.js';

// ---- unit geometries, all base-anchored (y from 0 to 1)
function archGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(-0.5, 1); s.lineTo(0.5, 1); s.lineTo(0.5, 0); s.lineTo(0.27, 0); s.lineTo(0.27, 0.5);
  s.absarc(0, 0.5, 0.27, 0, Math.PI, false);
  s.lineTo(-0.27, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -0.5);
  return g;
}
const GEO = (() => {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0);
  const cone = new THREE.ConeGeometry(0.5, 1, 12).translate(0, 0.5, 0);
  const roof = new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const dome = new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1);
  const sphere = new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0);
  const vault = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 2, 1);
  const disc = new THREE.CylinderGeometry(0.5, 0.5, 1, 32).translate(0, 0.5, 0);
  // rounded massif: a hemisphere pushed into ridges and gullies by layered pseudo-noise
  const peak = new THREE.SphereGeometry(0.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const pp = peak.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
    const a = Math.atan2(z, x), t = y / 0.5;
    const n = 1 + Math.sin(a * 5 + t * 4) * 0.1 + Math.sin(a * 11 - t * 7) * 0.06 + Math.sin(a * 23 + t * 3) * 0.03;
    const yy = Math.pow(t, 1.35) * (1 + Math.sin(a * 3) * 0.12);
    pp.setXYZ(i, x * n, yy, z * n);
  }
  peak.computeVertexNormals();
  return { box, cyl, cone, roof, dome, sphere, vault, disc, peak, arch: archGeometry() };
})();
const MATS = {
  std: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.02 }),
  metal: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.9 }),
  glow: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
};
let FACADE, SIGNS;
const SIGN_GEO = new THREE.PlaneGeometry(1, 1);

function buildingMesh(lm, dummy, color) {
  FACADE ||= facadeMaterial();
  const list = lm.blds;
  const mesh = new THREE.InstancedMesh(GEO.box, FACADE, list.length);
  const style = new Float32Array(list.length);
  list.forEach((q, i) => {
    dummy.position.set(q.x - lm.x, q.y || 0, q.z - lm.z);
    dummy.rotation.set(0, q.ry, 0);
    dummy.scale.set(q.w, q.h, q.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(q.tint));
    style[i] = q.style + (q.shop ? 16 : 0);
  });
  mesh.geometry = GEO.box.clone();
  mesh.geometry.setAttribute('aStyle', new THREE.InstancedBufferAttribute(style, 1));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return [mesh, ...groundingMeshes(lm, dummy, color)];
}

// Foundations, roof cornices and soft contact shadows: every building visibly sits on the ground.
let SHADOW_MAT;
function contactShadowMaterial() {
  if (SHADOW_MAT) return SHADOW_MAT;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.55, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  SHADOW_MAT = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: '#000000', polygonOffset: true, polygonOffsetFactor: -4 });
  return SHADOW_MAT;
}
const PLINTH_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
const SHADOW_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function groundingMeshes(lm, dummy, color) {
  const ground = lm.blds.filter((q) => !(q.y > 0));
  const n = ground.length, all = lm.blds.length;
  const plinth = new THREE.InstancedMesh(GEO.box, PLINTH_MAT, Math.max(1, n));
  const shadow = new THREE.InstancedMesh(SHADOW_GEO, contactShadowMaterial(), Math.max(1, n));
  const cornice = new THREE.InstancedMesh(GEO.box, PLINTH_MAT, Math.max(1, all));
  plinth.count = shadow.count = n; cornice.count = all;
  ground.forEach((q, i) => {
    // stone base slightly wider than the walls, half sunk into the ground
    dummy.position.set(q.x - lm.x, -0.15, q.z - lm.z); dummy.rotation.set(0, q.ry, 0); dummy.scale.set(q.w + 0.36, 0.6, q.d + 0.36); dummy.updateMatrix();
    plinth.setMatrixAt(i, dummy.matrix); plinth.setColorAt(i, color.set(q.style === 4 || q.style === 5 ? '#8f6a48' : '#b8ab94'));
    dummy.position.set(q.x - lm.x, 0.035, q.z - lm.z); dummy.scale.set(q.w + 3.2, 1, q.d + 3.2); dummy.updateMatrix();
    shadow.setMatrixAt(i, dummy.matrix);
  });
  lm.blds.forEach((q, i) => {
    // roof edge / parapet cornice
    dummy.position.set(q.x - lm.x, (q.y || 0) + q.h - 0.3, q.z - lm.z); dummy.rotation.set(0, q.ry, 0); dummy.scale.set(q.w + 0.24, 0.42, q.d + 0.24); dummy.updateMatrix();
    cornice.setMatrixAt(i, dummy.matrix); cornice.setColorAt(i, color.set(q.tint).multiplyScalar(0.93));
  });
  plinth.receiveShadow = true; cornice.castShadow = true; cornice.receiveShadow = true;
  shadow.renderOrder = -1;
  [plinth, shadow, cornice].forEach((m) => m.computeBoundingSphere());
  return [plinth, shadow, cornice];
}
function signMesh(lm, dummy) {
  SIGNS ||= atlasMaterial(shopSignCanvas(), 2, 8, 0.25);
  const list = lm.signs;
  const geo = SIGN_GEO.clone();
  const cell = new Float32Array(list.length);
  const mesh = new THREE.InstancedMesh(geo, SIGNS, list.length);
  list.forEach((q, i) => {
    dummy.position.set(q.x - lm.x, q.y + q.h / 2, q.z - lm.z);
    dummy.rotation.set(0, q.ry, 0);
    dummy.scale.set(q.w, q.h, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    cell[i] = q.cell;
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
  mesh.computeBoundingSphere();
  return mesh;
}

function buildMeshes(lm) {
  const groups = {};
  lm.prims.forEach((p) => {
    const k = `${p.g}|${p.glow ? 'glow' : p.metal ? 'metal' : 'std'}`;
    (groups[k] ||= []).push(p);
  });
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  return Object.entries(groups).map(([k, list]) => {
    const [g, m] = k.split('|');
    const mesh = new THREE.InstancedMesh(GEO[g], MATS[m], list.length);
    list.forEach((p, i) => {
      dummy.position.set(p.x - lm.x, p.y, p.z - lm.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(p.c));
    });
    mesh.castShadow = g !== 'disc';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }).concat(lm.blds.length ? buildingMesh(lm, dummy, color) : [], lm.signs.length ? [signMesh(lm, dummy)] : []);
}

function Landmark({ lm, registry }) {
  const meshes = useMemo(() => buildMeshes(lm), [lm]);
  const lang = useLang((s) => s.lang);
  const label = useMemo(() => {
    // floating labels follow the interface language
    const [gid, pi] = lm.id.split(':');
    const g = GOV_BY_ID[gid], place = PLACES[GOVERNORATES.indexOf(g)]?.[+pi];
    const t = labelTexture(place ? place.name : lm.name, lang === 'ar' ? g.ar : `${g.en} · ${g.ar}`);
    return new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false });
  }, [lm, lang]);
  return (
    <group position={[lm.x, 0, lm.z]} ref={(g) => { if (g) registry.current[lm.id] = g; }}>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <sprite material={label} position={[0, lm.major ? 34 : 24, 0]} scale={[lm.major ? 40 : 30, (lm.major ? 40 : 30) / 4, 1]} name="label" />
    </group>
  );
}

export default function Landmarks() {
  const registry = useRef({});
  const t = useRef(0);
  const labels = useGame((s) => s.settings.labels);
  const quality = useGame((s) => s.settings.quality);
  const range = quality === 'low' ? 650 : quality === 'medium' ? 900 : 1200;
  useFrame((_, dt) => {
    t.current += dt;
    if (t.current < 0.25) return;
    t.current = 0;
    LANDMARKS.forEach((lm) => {
      const g = registry.current[lm.id];
      if (!g) return;
      const d = Math.hypot(lm.x - vehicle.x, lm.z - vehicle.z);
      g.visible = d < range + (lm.type === 'mountain' || lm.type === 'mesa' ? 600 : 0);
      const s = g.getObjectByName('label');
      if (s) s.visible = labels && d < (lm.major ? 420 : 260) && d > 30;
    });
  });
  return <group>{LANDMARKS.map((lm) => <Landmark key={lm.id} lm={lm} registry={registry} />)}</group>;
}
