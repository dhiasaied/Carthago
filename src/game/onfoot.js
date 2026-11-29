// On foot: leave the car, walk into souks, stores and stations, interact with counters, merchants and
// vehicles. Movement uses the same inputs as driving (W/S forward/back, A/D turn, Shift run).
import { create } from 'zustand';
import { vehicle, input } from './vehicleState.js';
import { collidersNear } from './world.js';
import { traffic } from './traffic.js';
import { isLand } from '../data/geo.js';
import { onRoad } from '../data/roads.js';
import { venueAt } from '../data/venues.js';
import { useGame } from '../store/useGame.js';
import { L } from '../i18n/core.js';

export const walker = { active: false, x: 0, z: 0, h: 0, speed: 0, mode: 'stand', visible: false, k: 5, hidden: false };
export const useFoot = create(() => ({ active: false, prompt: null, nearCar: false, canExit: false, venue: null }));
// whoever the player currently is: the walker on foot, otherwise the car
export const subject = () => (walker.active ? walker : vehicle);

// ---- interactive spots, registered by the venues that are currently mounted
export const interactables = new Map();
export function register(list) {
  list.forEach((i) => interactables.set(i.id, i));
  return () => list.forEach((i) => interactables.delete(i.id));
}

const R = 0.38;
function push(px, pz, c, rad) {
  if (c.box) {
    const cs = Math.cos(c.ry), sn = Math.sin(c.ry), dx = px - c.x, dz = pz - c.z;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    if (Math.abs(lx) > c.hw + rad || Math.abs(lz) > c.hd + rad) return null;
    let qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
    let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
    if (d < 1e-5) {
      const pX = c.hw - Math.abs(lx), pZ = c.hd - Math.abs(lz);
      if (pX < pZ) { ex = Math.sign(lx) || 1; ez = 0; qx = ex * c.hw; qz = lz; } else { ex = 0; ez = Math.sign(lz) || 1; qz = ez * c.hd; qx = lx; }
      d = 1;
    } else if (d >= rad) return null;
    const ux = (ex / d) * cs + (ez / d) * sn, uz = -(ex / d) * sn + (ez / d) * cs;
    const cx = c.x + qx * cs + qz * sn, cz = c.z - qx * sn + qz * cs;
    return [cx + ux * rad, cz + uz * rad];
  }
  const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), m = (c.r || 2) + rad;
  if (d >= m) return null;
  const ux = d > 1e-5 ? dx / d : 1, uz = d > 1e-5 ? dz / d : 0;
  return [c.x + ux * m, c.z + uz * m];
}
const blockedAt = (x, z) => collidersNear(x, z).some((c) => push(x, z, c, R));

export function toggleFoot() {
  const s = useGame.getState();
  if (walker.active) {
    if (Math.hypot(walker.x - vehicle.x, walker.z - vehicle.z) > 5) { s.toast(L('Your car is not here', 'سيارتك ليست هنا'), L('Walk back to your car to drive again', 'عُد إلى سيارتك لتقود من جديد'), 'gps'); return false; }
    walker.active = false; walker.visible = false;
    useFoot.setState({ active: false, prompt: null });
    return true;
  }
  if (vehicle.kmh > 3 || vehicle.disabled || vehicle.carried || s.active?.status === 'countdown') { s.toast(L('Stop the car first', 'أوقف السيارة أوّلاً'), L('You can get out once the car has stopped', 'يمكنك النزول حين تتوقّف السيارة'), 'gps'); return false; }
  // step out on the driver's side (or anywhere free around the car)
  const rx = Math.cos(vehicle.heading), rz = -Math.sin(vehicle.heading);
  const spots = [[1.9, 0], [-1.9, 0], [0, -3.2], [0, 3.2], [2.6, -2], [-2.6, -2]];
  for (const [a, b] of spots) {
    const x = vehicle.x + rx * a + Math.sin(vehicle.heading) * b, z = vehicle.z + rz * a + Math.cos(vehicle.heading) * b;
    if (!blockedAt(x, z) && (isLand(x, z) || onRoad(x, z))) {
      Object.assign(walker, { active: true, visible: true, x, z, h: vehicle.heading, speed: 0, mode: 'stand' });
      vehicle.vx = vehicle.vz = 0;
      useFoot.setState({ active: true });
      return true;
    }
  }
  s.toast(L('No room to get out', 'لا مكان للنزول'), L('Move the car to a clearer spot', 'حرّك السيارة إلى مكان أوسع'), 'gps');
  return false;
}

export function interact() {
  const p = useFoot.getState().prompt;
  const it = p && interactables.get(p.id);
  if (it) it.act();
}

let promptT = 0;
export function tickWalker(dt) {
  if (!walker.active || walker.hidden) return;
  const turn = input.left - input.right, mv = input.up - input.down * 0.55;
  const run = input.boost && input.up;
  walker.h += turn * 2.7 * dt;
  const target = mv * (run ? 6.2 : 2.9);
  walker.speed += (target - walker.speed) * Math.min(1, dt * 9);
  let nx = walker.x + Math.sin(walker.h) * walker.speed * dt, nz = walker.z + Math.cos(walker.h) * walker.speed * dt;
  // walls, shelves, trees, vehicles; never into the sea
  const near = [...collidersNear(nx, nz)];
  for (const t of traffic) if (Math.abs(t.x - nx) < 6 && Math.abs(t.z - nz) < 6) near.push({ x: t.x, z: t.z, r: t.r || 2.1 });
  near.push({ x: vehicle.x, z: vehicle.z, hw: 0.95, hd: 2.2, ry: vehicle.heading, box: true });
  for (let pass = 0; pass < 2; pass++) for (const c of near) { const r = push(nx, nz, c, R); if (r) { nx = r[0]; nz = r[1]; } }
  if (isLand(nx, nz) || onRoad(nx, nz)) { walker.x = nx; walker.z = nz; }
  walker.mode = Math.abs(walker.speed) > 0.3 ? 'walk' : 'stand';
  walker.k = run ? 9 : 5;
  // nearest interactive spot within reach
  promptT += dt;
  if (promptT > 0.12) {
    promptT = 0;
    let best = null, bd = Infinity;
    for (const it of interactables.values()) {
      const d = Math.hypot(it.x - walker.x, it.z - walker.z);
      if (d < (it.r || 2.2) && d < bd) { bd = d; best = it; }
    }
    const nearCar = Math.hypot(walker.x - vehicle.x, walker.z - vehicle.z) < 4.5;
    const prompt = best ? { id: best.id, label: best.label(), icon: best.icon } : null;
    const cur = useFoot.getState();
    const venue = venueAt(walker.x, walker.z, 0)?.id || null;
    if (cur.prompt?.id !== prompt?.id || cur.prompt?.label !== prompt?.label || cur.nearCar !== nearCar || cur.venue !== venue) useFoot.setState({ prompt, nearCar, venue });
  }
}
// the car can be left when stopped near anything walkable
export function tickExitHint() {
  if (walker.active) return;
  const can = vehicle.kmh < 3 && !vehicle.disabled && !vehicle.carried;
  if (useFoot.getState().canExit !== can) useFoot.setState({ canExit: can });
}
