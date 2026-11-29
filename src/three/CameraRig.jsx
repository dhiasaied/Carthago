import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { vehicle } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';
import { em, useEm } from '../game/emergency.js';
import { mon } from '../game/monuments.js';
import { SITE_BY_GOV } from '../data/monumentSites.js';
import { walker } from '../game/onfoot.js';
import { ride } from '../game/rides.js';
import { collidersNear } from '../game/world.js';

const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();

// Smoothly damped multi-mode camera: chase, far chase, hood, top-down, cinematic, garage showroom, hero orbit.
function insideCollider(px, pz, c, pad) {
  if (c.box) {
    const cs = Math.cos(c.ry), sn = Math.sin(c.ry), dx = px - c.x, dz = pz - c.z;
    return Math.abs(dx * cs - dz * sn) < c.hw + pad && Math.abs(dx * sn + dz * cs) < c.hd + pad;
  }
  return Math.hypot(px - c.x, pz - c.z) < (c.r || 0) + pad;
}

export default function CameraRig() {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(vehicle.x, 1, vehicle.z));
  const lastTp = useRef(-1);
  const swoop = useRef(0);
  const orbit = useRef(0);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (import.meta.env.DEV && window.__freeCam) return; // visual QA: camera placed by hand
    const s = useGame.getState();
    const sceneView = useEm.getState().follow && em.focus && !s.panel;
    const monCam = mon.cam || mon.inspect;
    const onFoot = walker.active && !walker.hidden;
    let mode = s.panel === 'garage' ? 'garage' : s.hero ? 'hero' : monCam ? 'monument' : sceneView ? 'scene' : s.settings.camera;
    if (ride.active && !s.hero) mode = 'ride';
    else if (onFoot && !s.hero && !monCam) mode = 'foot';
    const src = mode === 'ride' ? ride : mode === 'foot' ? walker : vehicle;
    const h = src.heading ?? src.h;
    const fx = Math.sin(h), fz = Math.cos(h);
    const x = src.x, z = src.z;
    const kmh = mode === 'ride' ? ride.speed * 3.6 : mode === 'foot' ? 0 : vehicle.kmh;
    orbit.current += dt;

    // a teleport (mission start, fast travel) triggers a cinematic swoop from above
    if (lastTp.current !== vehicle.teleportFlag) {
      if (lastTp.current !== -1) {
        swoop.current = 1;
        camera.position.set(x - fx * 60, 70, z - fz * 60);
      }
      lastTp.current = vehicle.teleportFlag;
    }
    swoop.current = Math.max(0, swoop.current - dt * 0.45);

    let k = 5;
    switch (mode) {
      case 'monument': {
        const c = monCam, site = SITE_BY_GOV[c.gov];
        tmpPos.set(site.x + Math.sin(c.ang) * c.rad, c.hei, site.z + Math.cos(c.ang) * c.rad);
        tmpLook.set(site.x, c.look ?? 8, site.z); k = mon.cam ? 6 : 4; break;
      }
      case 'scene': {
        // emergency view: slow orbit over the accident scene / follows the recovery truck
        const f = em.focus, a = orbit.current * 0.12;
        tmpPos.set(f.x + Math.sin(a) * 26, 11, f.z + Math.cos(a) * 26);
        tmpLook.set(f.x, 1.2, f.z); k = 2.5; break;
      }
      case 'foot': {
        // over-the-shoulder; pulled in when a wall or shelf is between the walker and the camera
        let back = 4.2;
        const near = collidersNear(x, z);
        for (let t = 0.6; t <= 4.2; t += 0.3) {
          const px = x - fx * t, pz = z - fz * t;
          if (near.some((c) => insideCollider(px, pz, c, 0.25))) { back = Math.max(0.9, t - 0.4); break; }
        }
        // a little higher and looking slightly down, so the walker never hides what is ahead
        tmpPos.set(x - fx * back, 2.3 + back * 0.12 + (back < 2.5 ? 0.6 : 0), z - fz * back);
        tmpLook.set(x + fx * 3.5, 1.1, z + fz * 3.5); k = 10; break;
      }
      case 'ride': {
        let back = 9;
        const near = collidersNear(x, z);
        for (let t = 2; t <= 9; t += 0.5) { const px = x - fx * t, pz = z - fz * t; if (near.some((c) => insideCollider(px, pz, c, 0.4))) { back = Math.max(3, t - 0.6); break; } }
        tmpPos.set(x - fx * back, 3.4 + back * 0.12, z - fz * back); tmpLook.set(x + fx * 6, 1.4, z + fz * 6); k = 6; break;
      }
      case 'far': tmpPos.set(x - fx * 15, 6.2, z - fz * 15); tmpLook.set(x + fx * 6, 1.5, z + fz * 6); break;
      case 'hood': tmpPos.set(x + fx * 0.4, 1.32, z + fz * 0.4); tmpLook.set(x + fx * 20, 1.0, z + fz * 20); k = 30; break;
      case 'top': tmpPos.set(x - fx * 8, 62, z - fz * 8); tmpLook.set(x + fx * 6, 0, z + fz * 6); k = 4; break;
      case 'cinematic': {
        const a = orbit.current * 0.18 + h;
        tmpPos.set(x + Math.sin(a) * 13, 3 + Math.sin(orbit.current * 0.3) * 1.6, z + Math.cos(a) * 13);
        tmpLook.set(x, 0.9, z); k = 3; break;
      }
      case 'garage': {
        const a = orbit.current * 0.25;
        tmpPos.set(x + Math.sin(a) * 7.6, 2.0, z + Math.cos(a) * 7.6);
        // shift the aim to the right so the car sits left of the garage panel on wide screens
        const shift = state.size.width > 860 ? 2.6 : 0;
        tmpLook.set(x + Math.cos(a) * shift, 0.7, z - Math.sin(a) * shift); k = 3; break;
      }
      case 'hero': {
        const a = orbit.current * 0.08 + 0.6;
        tmpPos.set(x + Math.sin(a) * 11, 2.6, z + Math.cos(a) * 11);
        tmpLook.set(x, 1.0, z); k = 2; break;
      }
      default: {
        const portrait = state.size.width < state.size.height ? 1.45 : 1;
        const back = (7.6 + Math.min(kmh, 300) / 300 * 2.4) * portrait;
        tmpPos.set(x - fx * back, (2.9 + kmh / 300 * 0.6) * (portrait > 1 ? 1.35 : 1), z - fz * back);
        tmpLook.set(x + fx * 5, 1.2, z + fz * 5);
        k = 9;
      }
    }
    if (swoop.current > 0) k *= 1 - swoop.current * 0.85;
    const f = 1 - Math.exp(-k * dt);
    // never let a bad frame (NaN target) poison the smoothed camera for good
    if (!Number.isFinite(tmpPos.x + tmpPos.y + tmpPos.z) || !Number.isFinite(tmpLook.x + tmpLook.y + tmpLook.z)) return;
    if (!Number.isFinite(camera.position.x + camera.position.y + camera.position.z)) camera.position.copy(tmpPos);
    if (!Number.isFinite(look.current.x + look.current.y + look.current.z)) look.current.copy(tmpLook);
    camera.position.lerp(tmpPos, mode === 'hood' ? 1 : f);
    look.current.lerp(tmpLook, mode === 'hood' ? 1 : Math.min(1, f * 1.6));
    if (camera.position.y < 0.8) camera.position.y = 0.8;
    if (em.shake > 0.01) camera.position.add(tmpPos.set((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(em.shake * 0.6));
    camera.lookAt(look.current);
    const targetFov = (mode === 'hood' ? 70 : 55) + Math.min(kmh, 320) / 320 * 16 + (vehicle.boosting ? 6 : 0);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  });
  return null;
}
