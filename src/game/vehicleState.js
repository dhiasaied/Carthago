// Mutable per-frame state shared between the 3D scene and the HUD (never stored in React state).
import { ROAD_NODES } from '../data/roads.js';

// Start on the Carthage–Tunis road just below Sidi Bou Said (roads are kept clear of buildings).
const [sx, sz] = ROAD_NODES.carthage;
const [tx, tz] = ROAD_NODES.tunis;
const start = { x: sx + (tx - sx) * 0.08, z: sz + (tz - sz) * 0.08 };

export const vehicle = {
  x: start.x,
  z: start.z,
  heading: Math.atan2(tx - sx, tz - sz),
  vx: 0,
  vz: 0,
  speed: 0, // signed forward speed, units/s
  kmh: 0,
  gear: 'N',
  rpm: 0,
  boost: 1, // 0..1 nitro tank
  boosting: false,
  onRoad: true,
  govIndex: 0,
  hits: 0,
  odometer: 0, // units
  teleportFlag: 0,
  steer: 0,
  hold: 0, // photo hold progress 0..1
  signal: null, // hidden-object distance
  nav: null, // { x, z, label, dist }
};

// Inputs written by keyboard + touch controls.
export const input = { up: 0, down: 0, left: 0, right: 0, brake: 0, boost: 0 };

export function teleport(x, z, heading) {
  vehicle.x = x; vehicle.z = z; vehicle.heading = heading;
  vehicle.vx = 0; vehicle.vz = 0; vehicle.speed = 0;
  vehicle.teleportFlag++;
}

export const UNIT_TO_KMH = 3.6;
