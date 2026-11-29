// Tunisian vehicle library: low-poly models built from shaped parts and merged into three meshes
// (body paint · fixed trim/interior · glass). Used by the AI traffic, the stations and the player.
// Models are "inspired by" real vehicles seen on Tunisian roads, incl. the locally built Wallyscar range.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { atlasMaterial } from './facades.js';

const COL = {
  black: '#141518', trim: '#2a2c30', chrome: '#c9ced3', light: '#fff6d8', tail: '#b3121b', amber: '#ff9a1f',
  red: '#c9302c', blue: '#1f5fae', white: '#f4f4f2', seat: '#3a332c', dash: '#1c1d20', grey: '#8a9096', yellowSign: '#ffe27a', orange: '#ff8a1a',
  sand: '#c9b38a', cargo: '#eceae4', rack: '#3a3d42', helmet: '#1c1c1e', riderTop: '#3a4a6a', jeans: '#2c3548', skin: '#b98a68',
};

// ---- part helpers ------------------------------------------------------------------------------
// p(role, [x, y, z], [sx, sy, sz], opts) : axis-aligned box centred at x,z, bottom at y
const P = (role, pos, size, o = {}) => ({ shape: o.shape || 'box', role, pos, size, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0 });
const cyl = (role, pos, r, len, axis = 'y', o = {}) => ({ shape: 'cyl', role, pos, size: [r, len, r], axis, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0 });

// a three-box (or two-box) passenger car: lower body, cabin glasshouse, roof, bumpers, lights, mirrors, seats
function car({ L, W, sill = 0.32, belt = 0.95, roof = 1.45, cabF = 0.55, cabB = -1.1, hood = 0.12, trunk = 0, clad = false, rails = false, twoTone = false }) {
  const parts = [];
  parts.push(P('paint', [0, sill, 0], [W, belt - sill, L]));                                  // body
  parts.push(P('paint', [0, belt - 0.02, L / 2 - (L / 2 - cabF) / 2], [W - 0.04, hood, L / 2 - cabF], { rx: -0.08 })); // bonnet crown
  if (trunk) parts.push(P('paint', [0, belt - 0.02, -L / 2 + trunk / 2], [W - 0.04, 0.1, trunk]));
  const cl = cabF - cabB, cz = (cabF + cabB) / 2;
  parts.push(P('glass', [0, belt, cz], [W - 0.16, roof - belt - 0.06, cl]));                   // glasshouse
  parts.push(P(twoTone ? 'black' : 'paint', [0, roof - 0.07, cz - 0.04], [W - 0.2, 0.08, cl - 0.25])); // roof panel
  [-1, 1].forEach((s) => {
    parts.push(P('paint', [s * (W / 2 - 0.09), belt, cabF - 0.08], [0.07, roof - belt - 0.05, 0.1], { rx: 0.42 }));  // A pillar
    parts.push(P('paint', [s * (W / 2 - 0.09), belt, cabB + 0.1], [0.08, roof - belt - 0.05, 0.16], { rx: -0.3 }));  // C pillar
    parts.push(P('paint', [s * (W / 2 + 0.08), belt + 0.02, cabF - 0.05], [0.14, 0.1, 0.22]));                      // mirror
    parts.push(P('light', [s * (W / 2 - 0.28), belt - 0.26, L / 2 - 0.02], [0.42, 0.16, 0.06]));                     // headlight
    parts.push(P('tail', [s * (W / 2 - 0.22), belt - 0.24, -L / 2 + 0.02], [0.34, 0.16, 0.06]));                     // tail light
    parts.push(P('black', [s * (W / 2 - 0.01), sill + 0.18, 0], [0.04, 0.04, L * 0.55]));                            // door seam
    if (clad) parts.push(P('black', [s * (W / 2 + 0.01), sill - 0.02, 0], [0.05, 0.3, L * 0.92]));                   // crossover cladding
    if (rails) parts.push(P('chrome', [s * (W / 2 - 0.22), roof, cz - 0.04], [0.05, 0.06, cl - 0.3]));
    parts.push(P('seat', [s * 0.36, sill + 0.15, cz + 0.05], [0.48, 0.42, 0.5]));                                    // front seats
    parts.push(P('seat', [s * 0.36, sill + 0.55, cz - 0.17], [0.48, 0.55, 0.1], { rx: -0.15 }));
  });
  parts.push(P('seat', [0, sill + 0.15, cz - 0.75], [W - 0.4, 0.4, 0.5]));                    // rear bench
  parts.push(P('dash', [0, belt - 0.1, cabF - 0.12], [W - 0.24, 0.22, 0.32]));                 // dashboard
  parts.push(cyl('black', [0.36, belt, cabF - 0.3], 0.17, 0.04, 'z', { rx: -0.4 }));          // steering wheel
  parts.push(P('black', [0, 0.12, L / 2 - 0.08], [W + 0.02, 0.32, 0.18]));                     // front bumper
  parts.push(P('black', [0, 0.12, -L / 2 + 0.08], [W + 0.02, 0.32, 0.18]));                    // rear bumper
  parts.push(P('trim', [0, belt - 0.4, L / 2 + 0.005], [W * 0.42, 0.18, 0.04]));               // grille
  return parts;
}
// a box van / minibus with a band of side windows
function van({ L, W, H, nose = 0.7, stripe = null, rack = false, sign = null, high = false }) {
  const parts = [];
  parts.push(P('paint', [0, 0.35, -nose / 2], [W, H - 0.35, L - nose]));                       // body
  parts.push(P('paint', [0, 0.35, L / 2 - nose / 2], [W, 0.62, nose]));                         // short bonnet
  parts.push(P('glass', [0, 0.97, L / 2 - nose - 0.05], [W - 0.12, H - 1.15, 0.2], { rx: 0.25 })); // windscreen
  [-1, 1].forEach((s) => {
    parts.push(P('glass', [s * (W / 2 + 0.005), 1.05, -nose / 2 - 0.1], [0.02, H - 1.45, L - nose - 0.6]));
    parts.push(P('paint', [s * (W / 2 + 0.1), 1.05, L / 2 - nose - 0.1], [0.14, 0.2, 0.16]));
    parts.push(P('light', [s * (W / 2 - 0.25), 0.72, L / 2 + 0.005], [0.36, 0.16, 0.05]));
    parts.push(P('tail', [s * (W / 2 - 0.08), 0.7, -L / 2 - 0.005], [0.16, 0.5, 0.05]));
    if (stripe) parts.push(P(stripe, [s * (W / 2 + 0.006), 0.82, -0.05], [0.02, 0.16, L - 0.2]));
    parts.push(P('seat', [s * 0.4, 0.5, L / 2 - nose - 0.7], [0.5, 0.45, 0.5]));
  });
  if (stripe) parts.push(P(stripe, [0, 0.82, L / 2 + 0.006], [W - 0.1, 0.16, 0.02]));
  for (let k = 0; k < 3; k++) parts.push(P('seat', [0, 0.5, L / 2 - nose - 1.6 - k * 0.9], [W - 0.3, 0.45, 0.5]));
  parts.push(P('glass', [0, 1.05, -L / 2 - 0.005], [W - 0.3, H - 1.5, 0.02]));
  parts.push(P('black', [0, 0.14, L / 2 + 0.05], [W + 0.02, 0.3, 0.16]));
  parts.push(P('black', [0, 0.14, -L / 2 - 0.05], [W + 0.02, 0.3, 0.16]));
  parts.push(P('trim', [0, 0.5, L / 2 + 0.01], [W * 0.5, 0.2, 0.03]));
  parts.push(P('black', [W / 2 + 0.004, 0.4, -0.3], [0.02, H - 0.9, 0.03]));                    // sliding door seam
  if (rack) {
    parts.push(P('rack', [0, H, -nose / 2], [W - 0.2, 0.06, L - nose - 0.6]));
    [-1, 1].forEach((s) => parts.push(P('rack', [s * (W / 2 - 0.12), H, -nose / 2], [0.05, 0.18, L - nose - 0.6])));
  }
  if (sign) parts.push(P(sign, [0, H, 0.3], [0.9, 0.24, 0.32]));
  if (high) parts.push(P('paint', [0, H, -nose / 2 - 0.3], [W - 0.15, 0.25, L - nose - 1]));
  return parts;
}

// ---- the models -------------------------------------------------------------------------------
const W4 = (fx, bx, w, r, wid = 0.24) => [[w, fx, r, wid], [-w, fx, r, wid], [w, bx, r, wid], [-w, bx, r, wid]];
export const MODELS = {
  // locally built Wallyscar range (Tunis) – rugged, boxy
  // The player's default car: black Wallyscar Iris (Tunis-built), modelled after the reference photo:
  // tall boxy body, round chrome-ringed headlights, six-slot grille, black arch flares and side steps,
  // upright framed windscreen, hard top with roll bar, spare wheel on the tailgate, full interior.
  wallys_iris: {
    name: ['Wallys Iris', 'واليس إيريس'], kind: 'crossover', L: 3.8, W: 1.76, H: 1.74,
    parts: () => {
      const a = [];
      a.push(P('paint', [0, 0.42, -0.05], [1.74, 0.64, 3.62]));                                   // body tub
      a.push(P('paint', [0, 1.04, 1.18], [1.7, 0.09, 1.28], { rx: -0.03 }));                       // bonnet
      a.push(P('paint', [0, 0.5, 1.79], [1.74, 0.6, 0.08]));                                       // front panel
      for (let k = 0; k < 6; k++) a.push(P('black', [-0.32 + k * 0.128, 0.68, 1.835], [0.07, 0.26, 0.02]));   // grille slots
      a.push(P('chrome', [0, 0.98, 1.835], [0.13, 0.07, 0.02]));                                   // badge
      [-1, 1].forEach((s) => {
        a.push(cyl('chrome', [s * 0.64, 0.82, 1.835], 0.15, 0.03, 'z'), cyl('light', [s * 0.64, 0.82, 1.85], 0.115, 0.03, 'z'));   // round headlights
        a.push(P('amber', [s * 0.64, 0.6, 1.84], [0.14, 0.05, 0.02]));                              // indicators
        a.push(P('black', [s * 0.905, 0.4, 1.22], [0.1, 0.36, 1.0]), P('black', [s * 0.905, 0.4, -1.22], [0.1, 0.36, 1.0]));   // arch flares
        a.push(P('black', [s * 0.93, 0.3, 0], [0.14, 0.06, 1.3]));                                // side step
        a.push(P('black', [s * 0.88, 0.62, -0.05], [0.02, 0.5, 0.02]), P('black', [s * 0.88, 0.62, -1.05], [0.02, 0.5, 0.02]));  // door seams
        a.push(P('black', [s * 0.885, 0.9, -0.2], [0.03, 0.04, 0.14]));                           // door handle
        a.push(P('black', [s * 0.96, 1.18, 0.38], [0.16, 0.14, 0.08]), P('black', [s * 0.9, 1.12, 0.4], [0.08, 0.03, 0.03])); // mirror + stalk
        a.push(P('glass', [s * 0.866, 1.08, -0.45], [0.02, 0.52, 1.55]));                          // side windows
        a.push(P('black', [s * 0.86, 1.06, 0.38], [0.06, 0.6, 0.06], { rx: 0.12 }));               // A pillar
        a.push(P('black', [s * 0.86, 1.06, -0.5], [0.07, 0.6, 0.06]));                             // B pillar / roll bar
        a.push(P('tail', [s * 0.72, 0.82, -1.865], [0.16, 0.28, 0.03]));
        a.push(P('seat', [s * 0.38, 0.62, -0.35], [0.48, 0.32, 0.48]), P('seat', [s * 0.38, 0.9, -0.6], [0.48, 0.55, 0.1], { rx: -0.12 }));
      });
      a.push(P('glass', [0, 1.08, 0.4], [1.62, 0.56, 0.04], { rx: 0.12 }), P('black', [0, 1.66, 0.36], [1.7, 0.07, 0.09]));  // windscreen + frame
      a.push(P('black', [0, 1.68, -0.52], [1.72, 0.08, 1.85]));                                   // hard top
      a.push(P('glass', [0, 1.06, -1.86], [1.3, 0.48, 0.02]));                                      // rear window
      a.push(P('paint', [0, 0.42, -1.85], [1.74, 0.62, 0.06]));                                     // tailgate
      a.push(cyl('black', [0, 0.95, -1.98], 0.32, 0.22, 'z'), cyl('chrome', [0, 0.95, -2.1], 0.17, 0.02, 'z'));   // spare wheel
      a.push(P('black', [0, 0.18, 1.88], [1.86, 0.3, 0.24]), P('trim', [0, 0.1, 1.98], [1.2, 0.1, 0.05]));       // bumper + skid plate
      a.push(P('black', [0, 0.18, -1.92], [1.86, 0.3, 0.2]));
      a.push(P('seat', [0, 0.62, -1.25], [1.4, 0.32, 0.45]), P('seat', [0, 0.9, -1.45], [1.4, 0.5, 0.1]));
      a.push(P('dash', [0, 0.95, 0.22], [1.6, 0.22, 0.28]));
      [0.42, 0.3].forEach((x) => a.push(cyl('light', [x, 1.05, 0.08], 0.045, 0.02, 'z')));       // dial faces
      a.push(cyl('black', [0.38, 1.02, 0.02], 0.17, 0.035, 'z', { rx: -0.35 }), P('black', [0, 0.72, -0.05], [0.05, 0.22, 0.05]));  // wheel, gear lever
      return a;
    },
    wheels: W4(1.22, -1.22, 0.8, 0.36, 0.25), plates: [2.012, -2.025], phys: { max: 0.62, accel: 0.78, grip: 1.06 },
    colors: ['#141518', '#f2a900', '#d9d9d6', '#2f6b4f', '#c8001a'],
  },
  wallys_216: {
    name: ['Wallys 216', 'واليس 216'], kind: 'crossover', L: 3.95, W: 1.76, H: 1.58,
    parts: () => [...car({ L: 3.95, W: 1.76, sill: 0.4, belt: 0.98, roof: 1.56, cabF: 0.42, cabB: -1.3, clad: true, twoTone: true }),
      P('black', [0, 0.95, 0.48], [1.72, 0.05, 0.05]), P('light', [0, 0.82, 1.98], [1.4, 0.05, 0.03])],
    wheels: W4(1.3, -1.28, 0.8, 0.36, 0.25), plates: [2.0, -2.0], phys: { max: 0.68, accel: 0.8, grip: 1.08 }, colors: ['#e8e6e1', '#1f5fae', '#c8001a', '#3a3d42', '#d27f2a'],
  },
  wallys_izis: {
    name: ['Wallys Izis', 'واليس إيزيس'], kind: 'roadster4x4', L: 3.45, W: 1.66, H: 1.55,
    parts: () => [
      P('paint', [0, 0.42, 0], [1.66, 0.55, 3.4]), P('paint', [0, 0.95, 0.95], [1.6, 0.14, 1.2], { rx: -0.06 }),
      P('glass', [0, 1.0, 0.32], [1.5, 0.45, 0.05], { rx: 0.3 }), P('black', [0, 1.45, 0.25], [1.54, 0.05, 0.06]),
      cyl('black', [0.72, 0.95, -0.75], 0.04, 0.75), cyl('black', [-0.72, 0.95, -0.75], 0.04, 0.75), P('black', [0, 1.68, -0.75], [1.48, 0.06, 0.06]),
      P('seat', [0.4, 0.7, -0.15], [0.5, 0.35, 0.5]), P('seat', [-0.4, 0.7, -0.15], [0.5, 0.35, 0.5]), P('seat', [0.4, 0.95, -0.42], [0.5, 0.55, 0.12]), P('seat', [-0.4, 0.95, -0.42], [0.5, 0.55, 0.12]),
      P('dash', [0, 0.9, 0.2], [1.4, 0.18, 0.2]), cyl('black', [0.4, 1.0, 0.05], 0.16, 0.04, 'z', { rx: -0.4 }),
      P('light', [0.55, 0.78, 1.71], [0.26, 0.22, 0.04]), P('light', [-0.55, 0.78, 1.71], [0.26, 0.22, 0.04]), P('tail', [0.62, 0.7, -1.71], [0.2, 0.15, 0.04]), P('tail', [-0.62, 0.7, -1.71], [0.2, 0.15, 0.04]),
      P('black', [0, 0.18, 1.72], [1.7, 0.3, 0.16]), P('black', [0, 0.18, -1.72], [1.7, 0.3, 0.16]), P('black', [0.84, 0.3, 0], [0.06, 0.35, 3.3]), P('black', [-0.84, 0.3, 0], [0.06, 0.35, 3.3]),
      cyl('black', [0, 0.95, -1.82], 0.33, 0.22, 'z'),
    ],
    wheels: W4(1.1, -1.1, 0.78, 0.36, 0.26), plates: [1.8, -1.95], phys: { max: 0.52, accel: 0.7, grip: 1.15 }, colors: ['#f2c200', '#3c6e47', '#e86a1a', '#f4f4f2', '#1f5fae'],
  },
  wallys_wolf: {
    name: ['Wallys Wolf', 'واليس وولف'], kind: 'buggy', L: 3.6, W: 1.8, H: 1.75,
    parts: () => {
      const a = [P('paint', [0, 0.5, 0.4], [1.6, 0.45, 2.4]), P('paint', [0, 0.95, 1.3], [1.5, 0.12, 0.8], { rx: -0.12 }), P('black', [0, 0.35, -0.6], [1.5, 0.3, 1.6])];
      [-1, 1].forEach((s) => {
        a.push(cyl('black', [s * 0.75, 0.95, 0.5], 0.045, 0.85, 'y', { rx: 0.25 }), cyl('black', [s * 0.75, 0.95, -0.9], 0.045, 0.8, 'y', { rx: -0.2 }));
        a.push(P('black', [s * 0.75, 1.72, -0.2], [0.07, 0.07, 1.45]));
        a.push(P('seat', [s * 0.38, 0.75, -0.25], [0.5, 0.35, 0.5]), P('seat', [s * 0.38, 1.0, -0.52], [0.5, 0.6, 0.12]));
        a.push(P('light', [s * 0.5, 0.95, 1.71], [0.2, 0.2, 0.04]), P('tail', [s * 0.62, 0.6, -1.4], [0.15, 0.12, 0.04]));
        a.push(P('paint', [s * 0.86, 0.75, 1.15], [0.18, 0.08, 0.9]), P('paint', [s * 0.86, 0.75, -1.15], [0.18, 0.08, 0.9]));
      });
      a.push(P('black', [0, 1.72, -0.2], [1.55, 0.07, 0.07]), P('black', [0, 1.6, 0.4], [1.55, 0.07, 0.07]));
      a.push(P('light', [0, 1.78, 0.4], [1.1, 0.12, 0.12]), P('dash', [0, 0.95, 0.35], [1.3, 0.2, 0.2]), cyl('black', [0.38, 1.05, 0.2], 0.16, 0.04, 'z', { rx: -0.4 }));
      return a;
    },
    wheels: W4(1.25, -1.15, 0.86, 0.44, 0.34), plates: [1.75, -1.5], phys: { max: 0.58, accel: 0.95, grip: 1.25 }, colors: ['#e86a1a', '#2b2d31', '#f2c200', '#4a6b3a', '#c8001a'],
  },
  wallys_annibal: {
    name: ['Wallys Annibal', 'واليس حنبعل'], kind: 'pickup4x4', L: 4.6, W: 1.85, H: 1.85,
    parts: () => {
      const a = [...car({ L: 2.6, W: 1.85, sill: 0.55, belt: 1.15, roof: 1.82, cabF: 0.75, cabB: -0.85, clad: true })].map((p) => ({ ...p, pos: [p.pos[0], p.pos[1], p.pos[2] + 0.95] }));
      a.push(P('paint', [0, 0.55, -1.2], [1.85, 0.5, 2.2]));
      [-1, 1].forEach((s) => a.push(P('paint', [s * 0.89, 1.05, -1.2], [0.07, 0.35, 2.2])));
      a.push(P('paint', [0, 1.05, -2.27], [1.85, 0.35, 0.07]), P('black', [0, 0.2, -2.3], [1.9, 0.3, 0.18]), P('black', [0.95, 0.9, 1.9], [0.12, 1.1, 0.12]));
      a.push(P('black', [0, 0.2, 2.27], [1.95, 0.4, 0.22]), P('rack', [0, 1.82, 0.95], [1.6, 0.08, 1.2]));
      [-1, 1].forEach((s) => a.push(P('tail', [s * 0.82, 0.85, -2.31], [0.16, 0.3, 0.04])));
      return a;
    },
    wheels: W4(1.45, -1.45, 0.86, 0.43, 0.3), plates: [2.4, -2.37], phys: { max: 0.56, accel: 0.78, grip: 1.12 }, colors: ['#3a3d42', '#c9b38a', '#f4f4f2', '#7a1c1c', '#2f4f6f'],
  },
  // everyday cars
  sedan: {
    name: ['Saloon', 'سيارة سيدان'], kind: 'car', L: 4.3, W: 1.72, H: 1.45,
    parts: () => car({ L: 4.3, W: 1.72, cabF: 0.6, cabB: -1.15, trunk: 0.9 }),
    wheels: W4(1.35, -1.25, 0.78, 0.32), plates: [2.17, -2.17], phys: { max: 0.7, accel: 0.8, grip: 1 }, colors: ['#e8e8e8', '#bfc5cb', '#1c1c1e', '#8a1c1c', '#2f4f6f', '#d9d2c0', '#5a5f66'],
  },
  hatch: {
    name: ['Hatchback', 'سيارة صغيرة'], kind: 'car', L: 3.85, W: 1.68, H: 1.48,
    parts: () => car({ L: 3.85, W: 1.68, cabF: 0.45, cabB: -1.6 }),
    wheels: W4(1.2, -1.2, 0.76, 0.31), plates: [1.94, -1.94], phys: { max: 0.66, accel: 0.82, grip: 1 }, colors: ['#c8001a', '#f4f4f2', '#1f5fae', '#bfc5cb', '#f2a900', '#2b2d31'],
  },
  suv: {
    name: ['SUV', 'سيارة رباعية'], kind: 'suv', L: 4.5, W: 1.85, H: 1.7,
    parts: () => car({ L: 4.5, W: 1.85, sill: 0.45, belt: 1.08, roof: 1.68, cabF: 0.6, cabB: -1.75, clad: true, rails: true }),
    wheels: W4(1.4, -1.35, 0.83, 0.37, 0.27), plates: [2.27, -2.27], phys: { max: 0.74, accel: 0.85, grip: 1.05 }, colors: ['#f4f4f2', '#1c1c1e', '#5a5f66', '#2f4f6f', '#7a6a55'],
  },
  offroad: {
    name: ['4x4 off-roader', 'سيارة 4×4'], kind: '4x4', L: 4.85, W: 1.9, H: 1.88,
    parts: () => [...car({ L: 4.85, W: 1.9, sill: 0.5, belt: 1.15, roof: 1.86, cabF: 0.75, cabB: -2.1, clad: true, rails: true }), cyl('black', [0, 1.05, -2.5], 0.38, 0.25, 'z'), P('chrome', [0, 0.95, 2.44], [1.3, 0.2, 0.04])],
    wheels: W4(1.45, -1.45, 0.88, 0.4, 0.3), plates: [2.45, -2.45], phys: { max: 0.72, accel: 0.8, grip: 1.1 }, colors: ['#f4f4f2', '#1c1c1e', '#bfc5cb', '#3a3d42', '#8a7a5a'],
  },
  pickup: {
    name: ['Pickup', 'شاحنة خفيفة'], kind: 'pickup', L: 5.2, W: 1.85, H: 1.78,
    parts: () => {
      const a = car({ L: 2.7, W: 1.85, sill: 0.5, belt: 1.1, roof: 1.76, cabF: 0.75, cabB: -0.9 }).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1], p.pos[2] + 1.25] }));
      a.push(P('paint', [0, 0.5, -1.25], [1.85, 0.45, 2.6]));
      [-1, 1].forEach((s) => a.push(P('paint', [s * 0.89, 0.95, -1.25], [0.07, 0.4, 2.6]), P('tail', [s * 0.82, 0.85, -2.56], [0.15, 0.3, 0.04])));
      a.push(P('paint', [0, 0.95, -2.52], [1.85, 0.4, 0.07]), P('black', [0, 0.2, -2.58], [1.9, 0.28, 0.15]), P('cargo', [0, 0.96, -1.2], [1.6, 0.5, 1.6]));
      return a;
    },
    wheels: W4(1.65, -1.6, 0.85, 0.38, 0.27), plates: [2.6, -2.63], phys: { max: 0.62, accel: 0.7, grip: 0.98 }, colors: ['#f4f4f2', '#bfc5cb', '#1c1c1e', '#8a1c1c', '#c9b38a'],
  },
  // Tunisian yellow taxi, modelled after the reference: a boxy three-box saloon, black wrap-around
  // bumpers, rectangular headlights flanking a chrome-ringed mesh grille, orange side markers, a double
  // checker band along the flanks, TAXI on the rear doors and a roof sign. The curb-side rear door opens.
  taxi: {
    name: ['Taxi', 'تاكسي'], kind: 'taxi', L: 4.4, W: 1.74, H: 1.62,
    parts: () => {
      const L = 4.4, W = 1.74, a = [];
      a.push(P('paint', [0, 0.32, 0], [W, 0.62, L]));                                              // lower body
      a.push(P('paint', [0, 0.93, 1.32], [W - 0.04, 0.09, 1.72], { rx: -0.03 }));                  // bonnet
      a.push(P('paint', [0, 0.93, -1.78], [W - 0.04, 0.08, 0.84]));                                // boot lid
      a.push(P('glass', [0, 0.95, -0.26], [W - 0.2, 0.47, 2.0]));                                   // glasshouse
      a.push(P('paint', [0, 1.4, -0.3], [W - 0.18, 0.08, 1.7]));                                    // roof
      [-1, 1].forEach((s) => {
        a.push(P('paint', [s * (W / 2 - 0.1), 0.95, 0.66], [0.07, 0.5, 0.1], { rx: -0.5 }));       // A pillar (leans back with the windscreen)
        a.push(P('paint', [s * (W / 2 - 0.1), 0.95, -0.28], [0.07, 0.47, 0.1]));                   // B pillar
        a.push(P('paint', [s * (W / 2 - 0.1), 0.95, -1.28], [0.08, 0.5, 0.16], { rx: 0.45 }));     // C pillar (leans forward with the rear window)
        a.push(P('black', [s * (W / 2 + 0.1), 1.0, 0.55], [0.16, 0.12, 0.08]), P('black', [s * (W / 2 + 0.03), 0.97, 0.6], [0.08, 0.03, 0.03]));   // mirror
        a.push(P('black', [s * (W / 2 + 0.006), 0.82, 0.2], [0.03, 0.04, 0.14]), P('black', [s * (W / 2 + 0.006), 0.82, -0.75], [0.03, 0.04, 0.14]));  // handles
        a.push(P('black', [s * (W / 2 + 0.004), 0.36, 0.25], [0.02, 0.5, 0.02]), P('black', [s * (W / 2 + 0.004), 0.36, -0.3], [0.02, 0.5, 0.02]));   // door seams
        a.push(P('amber', [s * (W / 2 + 0.005), 0.7, 1.6], [0.02, 0.06, 0.16]));                   // side marker
        a.push(P('chrome', [s * 0.56, 0.48, L / 2 + 0.002], [0.46, 0.3, 0.03]), P('light', [s * 0.56, 0.5, L / 2 + 0.012], [0.38, 0.23, 0.02]));  // headlight
        a.push(P('tail', [s * 0.58, 0.68, -L / 2 - 0.005], [0.44, 0.2, 0.03]), P('amber', [s * 0.3, 0.68, -L / 2 - 0.005], [0.12, 0.2, 0.03]));
        a.push(P('black', [s * (W / 2 + 0.03), 0.2, 1.95], [0.1, 0.24, 0.5]), P('black', [s * (W / 2 + 0.03), 0.2, -1.95], [0.1, 0.24, 0.5]));  // bumper returns
        a.push(P('seat', [s * 0.38, 0.47, 0.0], [0.5, 0.4, 0.5]), P('seat', [s * 0.38, 0.86, -0.24], [0.5, 0.55, 0.1], { rx: -0.15 }));
      });
      a.push(P('chrome', [0, 0.47, L / 2 + 0.002], [0.82, 0.32, 0.03]), P('black', [0, 0.49, L / 2 + 0.012], [0.72, 0.26, 0.02]));   // grille
      a.push(P('black', [0, 0.14, L / 2 + 0.07], [W + 0.08, 0.24, 0.16]), P('black', [0, 0.14, -L / 2 - 0.07], [W + 0.08, 0.24, 0.16]));  // bumpers
      a.push(P('seat', [0, 0.47, -0.95], [W - 0.4, 0.4, 0.5]), P('seat', [0, 0.86, -1.18], [W - 0.4, 0.55, 0.1]));
      a.push(P('dash', [0, 0.88, 0.58], [W - 0.26, 0.2, 0.3]), cyl('black', [0.38, 0.95, 0.38], 0.17, 0.035, 'z', { rx: -0.4 }));
      a.push(P('yellowSign', [0, 1.44, -0.3], [0.7, 0.2, 0.28]));                                  // roof sign
      return a;
    },
    // the checker band, TAXI lettering and the roof sign are a texture (decal) on the body
    decal: {
      w: 1024, h: 256,
      draw(x, w, h) {
        // band: two rows of checks (top strip of the texture)
        for (let i = 0; i < 64; i++) for (let r = 0; r < 2; r++) if ((i + r) % 2 === 0) { x.fillStyle = '#111'; x.fillRect(i * 16, r * 16, 16, 16); }
        x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = "900 88px Manrope, 'DIN Alternate', sans-serif"; x.fillText('TAXI', 256, 120);
        x.font = "700 72px 'Noto Kufi Arabic', sans-serif"; x.fillText('تاكسي', 768, 120);
        x.font = "900 78px Manrope, sans-serif"; x.fillText('TAXI', 256, 214);
      },
      quads: (() => {
        const W = 1.74, q = [];
        [-1, 1].forEach((s) => {
          q.push({ pos: [s * (W / 2 + 0.006), 0.83, 0.05], size: [3.7, 0.075], ry: s * Math.PI / 2, uv: [0, 0, 1, 0.125] });       // checker band
          q.push({ pos: [s * (W / 2 + 0.007), 0.58, -0.75], size: [0.62, 0.17], ry: s * Math.PI / 2, uv: [0, 0.33, 0.5, 0.6] });    // TAXI
        });
        q.push({ pos: [0, 1.54, -0.3 + 0.142], size: [0.6, 0.15], ry: 0, uv: [0, 0.73, 0.5, 0.95] });                             // roof sign, front
        q.push({ pos: [0, 1.54, -0.3 - 0.142], size: [0.6, 0.15], ry: Math.PI, uv: [0.5, 0.33, 1, 0.6] });                        // roof sign, back (Arabic)
        return q;
      })(),
    },
    // curb-side (right, local -x) rear door swings open when a passenger gets in or out
    doors: [{ type: 'swing', side: -1, hinge: [-0.875, 0.3, -0.29], len: 0.92, paintH: 0.62, glassH: 0.44 }],
    wheels: W4(1.36, -1.28, 0.79, 0.32), plates: [2.36, -2.36], phys: { max: 0.66, accel: 0.78, grip: 1 }, colors: ['#f2b705'], fixedColor: true,
  },
  collectif: {
    name: ['Shared taxi', 'تاكسي جماعي'], kind: 'van', L: 4.9, W: 1.8, H: 1.95,
    parts: () => van({ L: 4.9, W: 1.8, H: 1.95, nose: 0.65, stripe: 'blue', sign: 'yellowSign' }),
    wheels: W4(1.55, -1.55, 0.82, 0.34, 0.26), plates: [2.5, -2.5], phys: { max: 0.55, accel: 0.6, grip: 0.95 }, colors: ['#f2c200'], fixedColor: true,
  },
  louage: {
    name: ['Louage', 'لواج'], kind: 'van', L: 5.0, W: 1.9, H: 1.98,
    parts: () => van({ L: 5.0, W: 1.9, H: 1.98, nose: 0.85, stripe: 'red', rack: true }),
    wheels: W4(1.6, -1.6, 0.86, 0.34, 0.26), plates: [2.55, -2.55], phys: { max: 0.6, accel: 0.62, grip: 0.95 }, colors: ['#f4f4f2'], fixedColor: true,
  },
  // City bus, modelled after the reference: white body, blue stripe running along the flanks and across
  // the nose, a black-framed band of tinted windows, destination display, wipers, stalk mirrors, roof
  // air-conditioning pods and rear engine louvres. Two double doors on the curb side slide open at stops.
  bus: {
    name: ['City bus', 'حافلة'], kind: 'bus', L: 11.6, W: 2.5, H: 3.2,
    parts: () => {
      const L = 11.6, W = 2.5, a = [];
      a.push(P('paint', [0, 0.35, 0], [W, 2.78, L]));                                               // body
      a.push(P('black', [0, 0.3, 0], [W + 0.04, 0.22, L - 0.3]));                                    // skirt
      // curb side (-x): window band with mullions, the two door openings stay white
      [-1, 1].forEach((s) => {
        const x = s * (W / 2 + 0.006);
        a.push(P('glass', [x, 1.22, -0.55], [0.02, 1.3, 9.6]));
        for (let z = -5.2; z <= 4.3; z += 1.06) a.push(P('black', [x + s * 0.004, 1.22, z], [0.02, 1.3, 0.07]));
        a.push(P('black', [x + s * 0.004, 2.5, -0.55], [0.02, 0.08, 9.7]), P('black', [x + s * 0.004, 1.18, -0.55], [0.02, 0.06, 9.7]));
        a.push(P('blue', [x + s * 0.002, 0.98, 0], [0.02, 0.2, L - 0.2]));                          // blue stripe
        a.push(P('trim', [x, 0.55, -5.1], [0.02, 0.9, 0.8]));                                        // engine louvres
        a.push(P('black', [s * 1.4, 2.25, 5.55], [0.3, 0.05, 0.05]), P('black', [s * 1.55, 1.85, 5.55], [0.08, 0.6, 0.26]));  // stalk mirror
        a.push(P('light', [s * 0.85, 0.62, L / 2 + 0.008], [0.42, 0.16, 0.03]), P('tail', [s * 1.05, 0.75, -L / 2 - 0.005], [0.22, 0.5, 0.03]));
        a.push(P('amber', [s * 0.75, 0.82, L / 2 + 0.01], [0.24, 0.06, 0.02]));
      });
      a.push(P('glass', [0, 1.16, L / 2 + 0.005], [2.3, 1.48, 0.03]));                                // windscreen
      a.push(P('black', [0, 2.66, L / 2 + 0.008], [2.2, 0.38, 0.03]));                                // destination display
      a.push(P('blue', [0, 0.95, L / 2 + 0.012], [W, 0.2, 0.02]));                                    // stripe across the nose
      a.push(P('black', [0.35, 1.2, L / 2 + 0.02], [0.04, 1.1, 0.02], { rz: 0.6 }), P('black', [-0.6, 1.2, L / 2 + 0.02], [0.04, 1.1, 0.02], { rz: 0.6 }));   // wipers
      a.push(P('black', [0, 0.22, L / 2 + 0.08], [W + 0.06, 0.42, 0.2]), P('black', [0, 0.22, -L / 2 - 0.08], [W + 0.06, 0.42, 0.2]));
      for (let k = -1; k <= 1; k++) a.push(P('amber', [k * 0.12, 3.08, L / 2 - 0.05], [0.08, 0.05, 0.04]));
      a.push(P('glass', [0, 1.55, -L / 2 - 0.005], [2.0, 1.0, 0.03]));
      a.push(P('paint', [0, 3.13, 1.6], [2.0, 0.32, 2.8]), P('paint', [0, 3.13, -3.4], [2.0, 0.3, 2.4]));   // roof pods
      for (let k = 0; k < 8; k++) [-1, 1].forEach((s) => a.push(P('seat', [s * 0.75, 0.75, 3.0 - k * 1.05], [0.85, 0.45, 0.45])));
      a.push(P('dash', [0.6, 0.9, 5.3], [1.0, 0.35, 0.5]), cyl('black', [0.75, 1.25, 5.15], 0.24, 0.04, 'y'), P('seat', [0.75, 0.75, 4.75], [0.6, 0.45, 0.55]));
      return a;
    },
    decal: {
      w: 1024, h: 128,
      draw(x, w, h) {
        x.fillStyle = '#111'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffae00'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = "900 58px Manrope, sans-serif"; x.fillText('CITY BUS', 270, 64);
        x.font = "700 56px 'Noto Kufi Arabic', sans-serif"; x.fillText('حافلة المدينة', 760, 64);
      },
      quads: [{ pos: [0, 2.67, 5.83], size: [2.1, 0.3], ry: 0, uv: [0, 0, 1, 1] }],
    },
    // two double doors on the curb side (front and middle), each leaf slides apart
    doors: [
      { type: 'slide', side: -1, hinge: [-1.258, 0.42, 4.6], len: 0.55, dir: 1, paintH: 2.2, glassH: 1.9 },
      { type: 'slide', side: -1, hinge: [-1.258, 0.42, 4.6], len: 0.55, dir: -1, paintH: 2.2, glassH: 1.9 },
      { type: 'slide', side: -1, hinge: [-1.258, 0.42, 0.4], len: 0.55, dir: 1, paintH: 2.2, glassH: 1.9 },
      { type: 'slide', side: -1, hinge: [-1.258, 0.42, 0.4], len: 0.55, dir: -1, paintH: 2.2, glassH: 1.9 },
    ],
    wheels: [[1.05, 3.6, 0.5, 0.32], [-1.05, 3.6, 0.5, 0.32], [1.05, -2.8, 0.5, 0.32], [-1.05, -2.8, 0.5, 0.32]], plates: [5.92, -5.92], phys: { max: 0.42, accel: 0.4, grip: 0.9 }, colors: ['#f4f4f2'], fixedColor: true,
  },
  // two-wheelers, everywhere in Tunisian towns (Sfax is famous for them): a step-through scooter and a
  // small motorbike, each with a helmeted rider; rear plate only
  scooter: {
    name: ['Scooter', 'دراجة نارية صغيرة'], kind: 'moto', L: 1.85, W: 0.72, H: 1.75,
    parts: () => [
      P('paint', [0, 0.34, -0.38], [0.62, 0.42, 0.9]), P('paint', [0, 0.3, 0.55], [0.5, 0.7, 0.18], { rx: -0.25 }), P('black', [0, 0.28, 0.1], [0.4, 0.06, 0.6]),
      P('seat', [0, 0.76, -0.4], [0.34, 0.1, 0.72]), P('black', [0, 1.0, 0.62], [0.62, 0.05, 0.05]), cyl('black', [0, 0.5, 0.66], 0.035, 0.55, 'y', { rx: -0.3 }),
      P('light', [0, 0.95, 0.72], [0.16, 0.1, 0.04]), P('tail', [0, 0.62, -0.84], [0.14, 0.06, 0.03]), P('amber', [0.26, 0.98, 0.66], [0.05, 0.04, 0.03]), P('amber', [-0.26, 0.98, 0.66], [0.05, 0.04, 0.03]),
      // rider: legs, torso, arms to the handlebar, helmet
      P('jeans', [0.13, 0.32, 0.05], [0.12, 0.5, 0.14], { rx: -1.1 }), P('jeans', [-0.13, 0.32, 0.05], [0.12, 0.5, 0.14], { rx: -1.1 }),
      P('riderTop', [0, 0.82, -0.3], [0.42, 0.62, 0.26], { rx: 0.12 }), P('riderTop', [0.2, 1.08, -0.15], [0.09, 0.09, 0.62], { rx: 0.25 }), P('riderTop', [-0.2, 1.08, -0.15], [0.09, 0.09, 0.62], { rx: 0.25 }),
      P('skin', [0, 1.42, -0.24], [0.14, 0.1, 0.14]), P('helmet', [0, 1.5, -0.24], [0.3, 0.3, 0.32]), P('glass', [0, 1.53, -0.07], [0.24, 0.12, 0.02]),
    ],
    wheels: [[0, 0.64, 0.24, 0.12], [0, -0.6, 0.24, 0.12]], plates: [null, -0.875], plateY: 0.5, phys: { max: 0.3, accel: 0.6, grip: 0.9 },
    colors: ['#c8001a', '#f4f4f2', '#1f5fae', '#2b2d31', '#e8b33a', '#2c7a55'],
  },
  motorbike: {
    name: ['Motorbike', 'دراجة نارية'], kind: 'moto', L: 2.1, W: 0.78, H: 1.8,
    parts: () => [
      P('paint', [0, 0.78, 0.22], [0.36, 0.26, 0.6]), P('black', [0, 0.38, 0.05], [0.34, 0.42, 0.5]), cyl('chrome', [0.2, 0.36, -0.45], 0.05, 0.75, 'z'),
      P('seat', [0, 0.86, -0.38], [0.3, 0.1, 0.62]), P('paint', [0, 0.75, -0.78], [0.28, 0.12, 0.3]), cyl('black', [0, 0.55, 0.72], 0.03, 0.62, 'y', { rx: -0.45 }),
      P('black', [0, 1.06, 0.6], [0.7, 0.05, 0.05]), cyl('light', [0, 0.98, 0.82], 0.09, 0.05, 'z'), P('tail', [0, 0.84, -0.94], [0.12, 0.06, 0.03]),
      P('amber', [0.2, 0.98, 0.78], [0.05, 0.04, 0.03]), P('amber', [-0.2, 0.98, 0.78], [0.05, 0.04, 0.03]),
      P('jeans', [0.15, 0.5, -0.1], [0.12, 0.55, 0.14], { rx: -0.7 }), P('jeans', [-0.15, 0.5, -0.1], [0.12, 0.55, 0.14], { rx: -0.7 }),
      P('riderTop', [0, 0.92, -0.32], [0.42, 0.6, 0.26], { rx: 0.45 }), P('riderTop', [0.22, 1.1, 0.05], [0.09, 0.09, 0.6], { rx: 0.2 }), P('riderTop', [-0.22, 1.1, 0.05], [0.09, 0.09, 0.6], { rx: 0.2 }),
      P('helmet', [0, 1.4, -0.05], [0.3, 0.3, 0.32]), P('glass', [0, 1.45, 0.11], [0.24, 0.12, 0.02]),
    ],
    wheels: [[0, 0.72, 0.31, 0.14], [0, -0.7, 0.31, 0.16]], plates: [null, -0.98], plateY: 0.62, phys: { max: 0.55, accel: 0.9, grip: 0.95 },
    colors: ['#1c1c1e', '#c8001a', '#1f5fae', '#d9d9d6'],
  },
  // intercity coach: tall, three axles, red and blue stripes, luggage bays, destination display
  coach: {
    name: ['Intercity coach', 'حافلة بين المدن'], kind: 'bus', L: 12.2, W: 2.55, H: 3.55,
    parts: () => {
      const L = 12.2, W = 2.55, a = [];
      a.push(P('paint', [0, 0.38, 0], [W, 3.1, L]), P('black', [0, 0.34, 0], [W + 0.04, 0.2, L - 0.4]));
      [-1, 1].forEach((s) => {
        const x = s * (W / 2 + 0.006);
        a.push(P('glass', [x, 1.85, -0.3], [0.02, 1.25, L - 2.4]));
        for (let z = -5.4; z <= 4.8; z += 1.3) a.push(P('black', [x + s * 0.004, 1.85, z], [0.02, 1.25, 0.06]));
        a.push(P('red', [x + s * 0.002, 1.5, 0], [0.02, 0.14, L - 0.3]), P('blue', [x + s * 0.002, 1.3, 0], [0.02, 0.14, L - 0.3]));
        for (const z of [-3.4, -1.2, 1.0]) a.push(P('black', [x + s * 0.004, 0.55, z], [0.02, 0.7, 0.03]), P('black', [x + s * 0.004, 0.55, z + 1.9], [0.02, 0.7, 0.03]));   // luggage bays
        a.push(P('black', [s * 1.42, 2.6, 5.85], [0.3, 0.05, 0.05]), P('black', [s * 1.58, 2.15, 5.85], [0.08, 0.6, 0.26]));
        a.push(P('light', [s * 0.9, 0.62, L / 2 + 0.008], [0.42, 0.16, 0.03]), P('tail', [s * 1.05, 0.8, -L / 2 - 0.005], [0.22, 0.6, 0.03]), P('amber', [s * 0.72, 0.82, L / 2 + 0.01], [0.22, 0.06, 0.02]));
      });
      a.push(P('glass', [0, 1.25, L / 2 + 0.005], [2.35, 1.75, 0.03]), P('black', [0, 3.05, L / 2 + 0.008], [2.2, 0.36, 0.03]));
      a.push(P('red', [0, 1.05, L / 2 + 0.012], [W, 0.14, 0.02]), P('black', [0.4, 1.4, L / 2 + 0.02], [0.04, 1.2, 0.02], { rz: 0.6 }), P('black', [-0.6, 1.4, L / 2 + 0.02], [0.04, 1.2, 0.02], { rz: 0.6 }));
      a.push(P('black', [0, 0.24, L / 2 + 0.08], [W + 0.06, 0.42, 0.2]), P('black', [0, 0.24, -L / 2 - 0.08], [W + 0.06, 0.42, 0.2]), P('glass', [0, 1.9, -L / 2 - 0.005], [2.1, 1.0, 0.03]));
      for (let k = 0; k < 10; k++) [-1, 1].forEach((s) => a.push(P('seat', [s * 0.72, 1.35, 4.4 - k * 0.95], [0.85, 0.5, 0.45])));
      a.push(P('dash', [0.6, 1.15, 5.6], [1.0, 0.35, 0.5]), cyl('black', [0.75, 1.5, 5.45], 0.24, 0.04, 'y'));
      return a;
    },
    decal: {
      w: 1024, h: 128,
      draw(x, w, h) {
        x.fillStyle = '#111'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffae00'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = '900 56px Manrope, sans-serif'; x.fillText('INTERCITY', 270, 64); x.font = "700 56px 'Noto Kufi Arabic', sans-serif"; x.fillText('بين المدن', 760, 64);
      },
      quads: [{ pos: [0, 3.06, 6.135], size: [2.1, 0.3], ry: 0, uv: [0, 0, 1, 1] }],
    },
    doors: [{ type: 'slide', side: -1, hinge: [-1.283, 0.45, 5.0], len: 0.5, dir: 1, paintH: 2.45, glassH: 2.1 }, { type: 'slide', side: -1, hinge: [-1.283, 0.45, 5.0], len: 0.5, dir: -1, paintH: 2.45, glassH: 2.1 }],
    wheels: [[1.08, 4.0, 0.52, 0.32], [-1.08, 4.0, 0.52, 0.32], [1.08, -2.6, 0.52, 0.32], [-1.08, -2.6, 0.52, 0.32], [1.08, -3.75, 0.52, 0.32], [-1.08, -3.75, 0.52, 0.32]],
    plates: [6.2, -6.2], phys: { max: 0.45, accel: 0.4, grip: 0.9 }, colors: ['#f4f4f2'], fixedColor: true,
  },
  delivery: {
    name: ['Delivery van', 'شاحنة توزيع'], kind: 'van', L: 5.0, W: 1.95, H: 2.3,
    parts: () => van({ L: 5.0, W: 1.95, H: 2.3, nose: 0.9, high: false }).filter((p) => !(p.role === 'glass' && Math.abs(p.pos[0]) > 0.9)),
    wheels: W4(1.6, -1.6, 0.88, 0.35, 0.26), plates: [2.55, -2.55], phys: { max: 0.55, accel: 0.55, grip: 0.95 }, colors: ['#f4f4f2', '#e8e8e8', '#d9d2c0', '#2f4f6f'],
  },
  truck: {
    name: ['Truck', 'شاحنة'], kind: 'truck', L: 7.6, W: 2.4, H: 3.4,
    parts: () => {
      const a = [P('paint', [0, 0.65, 2.85], [2.3, 2.1, 1.9]), P('glass', [0, 1.6, 3.81], [2.1, 0.95, 0.04]), P('black', [0, 0.45, 0], [1.0, 0.35, 7.4]),
        P('cargo', [0, 0.95, -1.05], [2.4, 2.45, 5.4]), P('black', [0, 0.35, 3.82], [2.35, 0.45, 0.1]), P('trim', [0, 0.95, 3.81], [1.3, 0.45, 0.04])];
      [-1, 1].forEach((s) => a.push(P('light', [s * 0.85, 0.75, 3.83], [0.35, 0.18, 0.04]), P('tail', [s * 1.0, 0.75, -3.76], [0.25, 0.18, 0.04]), P('black', [s * 1.28, 1.9, 3.55], [0.06, 0.5, 0.2])));
      return a;
    },
    wheels: [[1.0, 2.75, 0.5, 0.32], [-1.0, 2.75, 0.5, 0.32], [1.0, -1.8, 0.5, 0.4], [-1.0, -1.8, 0.5, 0.4]], plates: [3.85, -3.8], phys: { max: 0.45, accel: 0.42, grip: 0.9 }, colors: ['#f4f4f2', '#1f5fae', '#c8001a', '#2c7a55'],
  },
};
export const MODEL_KEYS = Object.keys(MODELS);
export const PLAYER_MODELS = ['wallys_iris', 'gt', 'wallys_216', 'wallys_izis', 'wallys_wolf', 'wallys_annibal', 'sedan', 'suv', 'offroad', 'pickup'];

// ---- geometry --------------------------------------------------------------------------------
const GCACHE = {};
function partGeometry(p) {
  let g;
  if (p.shape === 'cyl') {
    const [r, len] = p.size;
    g = new THREE.CylinderGeometry(r, r, len, 12);
    if (p.axis === 'x') g.rotateZ(Math.PI / 2);
    if (p.axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(0, p.axis === 'y' ? len / 2 : 0, 0);
  } else {
    g = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]).translate(0, p.size[1] / 2, 0);
  }
  g.rotateX(p.rx); g.rotateY(p.ry); g.rotateZ(p.rz);
  g.translate(p.pos[0], p.pos[1], p.pos[2]);
  const c = new THREE.Color(COL[p.role] || '#ffffff');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g.index ? g.toNonIndexed() : g;
}
const DECAL_MATS = {};
export function decalMaterial(key) {
  const D = MODELS[key].decal;
  if (!D) return null;
  if (DECAL_MATS[key]) return DECAL_MATS[key];
  const c = document.createElement('canvas'); c.width = D.w; c.height = D.h;
  D.draw(c.getContext('2d'), D.w, D.h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (DECAL_MATS[key] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
}
function decalGeometry(key) {
  const D = MODELS[key].decal;
  if (!D) return null;
  const list = D.quads.map((q) => {
    const g = new THREE.PlaneGeometry(q.size[0], q.size[1]);
    const uv = g.attributes.uv, [u0, v0, u1, v1] = q.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), 1 - (v0 + (1 - uv.getY(i)) * (v1 - v0)));
    g.rotateY(q.ry || 0); g.translate(q.pos[0], q.pos[1], q.pos[2]);
    return g;
  });
  return mergeGeometries(list);
}
// lamp anchors read from a model's own parts: brake (tail, rear), head (light, front), indicators (amber, else tail corners)
const LCACHE = {};
export function modelLamps(key) {
  if (LCACHE[key]) return LCACHE[key];
  const M = MODELS[key], parts = M.parts(), half = M.L / 2;
  const at = (q) => ({ x: q.pos[0], y: q.pos[1] + q.size[1] / 2, z: q.pos[2] + Math.sign(q.pos[2]) * 0.03, sx: q.size[0] * 1.05, sy: q.size[1] * 1.05 });
  const tail = parts.filter((q) => q.role === 'tail' && q.pos[2] < -half + 0.4).map(at);
  const head = parts.filter((q) => q.role === 'light' && q.shape !== 'cyl' ? q.pos[2] > half - 0.4 : q.role === 'light' && q.pos[2] > half - 0.4).map((q) => (q.shape === 'cyl' ? { x: q.pos[0], y: q.pos[1], z: q.pos[2] + 0.03, sx: q.size[0] * 2, sy: q.size[0] * 2 } : at(q)));
  let ind = parts.filter((q) => q.role === 'amber' && Math.abs(q.pos[2]) > half - 0.5 && q.pos[1] < 1.6).map(at);
  if (!ind.length) ind = tail.map((t) => ({ ...t, x: t.x * 1.06, sx: t.sx * 0.5 }));
  return (LCACHE[key] = { tail, head, ind });
}
export function modelGeometry(key) {
  if (GCACHE[key]) return GCACHE[key];
  const parts = MODELS[key].parts();
  const by = { paint: [], fixed: [], glass: [] };
  parts.forEach((p) => by[p.role === 'paint' ? 'paint' : p.role === 'glass' ? 'glass' : 'fixed'].push(partGeometry(p)));
  const merge = (list) => (list.length ? mergeGeometries(list) : new THREE.BufferGeometry());
  return (GCACHE[key] = { paint: merge(by.paint), fixed: merge(by.fixed), glass: merge(by.glass), decal: decalGeometry(key) });
}

export const MATS = {
  paint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.32, metalness: 0.45 }),
  fixed: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#1d2a36', roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.62 }),
  tyre: new THREE.MeshStandardMaterial({ color: '#121212', roughness: 0.92 }),
  rim: new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.3, metalness: 0.9 }),
};
export const TYRE_GEO = new THREE.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2);
export const RIM_GEO = new THREE.CylinderGeometry(0.62, 0.62, 1.04, 8).rotateZ(Math.PI / 2);

// ---- doors: each leaf is drawn as a body-coloured panel plus a glass pane, moved by the opening amount
const DM = new THREE.Matrix4(), DR = new THREE.Matrix4(), DT = new THREE.Matrix4(), DS = new THREE.Matrix4();
export function doorMatrices(door, open, base, outPaint, outGlass) {
  const [hx, hy, hz] = door.hinge, len = door.len;
  DM.copy(base).multiply(DT.makeTranslation(hx, hy, hz));
  if (door.type === 'swing') {
    DM.multiply(DR.makeRotationY(-door.side * open * 1.1));
    outPaint.copy(DM).multiply(DT.makeTranslation(0, door.paintH / 2, -len / 2)).multiply(DS.makeScale(0.045, door.paintH, len));
    outGlass.copy(DM).multiply(DT.makeTranslation(0, door.paintH + door.glassH / 2, -len / 2 + 0.04)).multiply(DS.makeScale(0.03, door.glassH, len - 0.12));
  } else {
    const dz = door.dir * (len / 2 + len * 0.95 * open), dx = door.side * 0.07 * Math.min(1, open * 3);
    DM.multiply(DT.makeTranslation(dx, 0, dz));
    outPaint.copy(DM).multiply(DT.makeTranslation(0, door.paintH / 2, 0)).multiply(DS.makeScale(0.04, door.paintH, len));
    outGlass.copy(DM).multiply(DT.makeTranslation(door.side * 0.012, (door.paintH - door.glassH) / 2 + door.glassH / 2, 0)).multiply(DS.makeScale(0.03, door.glassH, len * 0.78));
  }
}
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

// ---- Tunisian registration plates: white plate, black characters, "NNNN تونس NNN" ---------------
export function plateText(seed) {
  let s = (seed * 2654435761) >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const series = 100 + Math.floor(r() * 165), num = 1 + Math.floor(r() * 9998);
  return { series, num, text: `${num} تونس ${series}` };
}
export function drawPlate(x, ox, oy, w, h, plate) {
  x.fillStyle = '#fbfbf8'; x.fillRect(ox, oy, w, h);
  x.strokeStyle = '#111'; x.lineWidth = Math.max(2, h * 0.06); x.strokeRect(ox + h * 0.05, oy + h * 0.05, w - h * 0.1, h - h * 0.1);
  x.fillStyle = '#111'; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.font = `700 ${Math.round(h * 0.62)}px 'Noto Kufi Arabic', Manrope, sans-serif`;
  x.fillText('تونس', ox + w / 2, oy + h * 0.52);
  x.font = `800 ${Math.round(h * 0.66)}px Manrope, 'DIN Alternate', sans-serif`;
  x.fillText(String(plate.num), ox + w * 0.2, oy + h * 0.54);          // vehicle number (left)
  x.fillText(String(plate.series), ox + w * 0.82, oy + h * 0.54);      // series (right)
}
const PCOLS = 4, PROWS = 16;
let PLATE_MAT;
export function plateMaterial() {
  if (PLATE_MAT) return PLATE_MAT;
  const c = document.createElement('canvas'); c.width = 256 * PCOLS; c.height = 56 * PROWS;
  const x = c.getContext('2d');
  for (let i = 0; i < PCOLS * PROWS; i++) drawPlate(x, (i % PCOLS) * 256, Math.floor(i / PCOLS) * 56, 256, 56, plateText(i + 7));
  return (PLATE_MAT = atlasMaterial(c, PCOLS, PROWS, 0.1));
}
export const PLATE_GEO = new THREE.PlaneGeometry(0.52, 0.12);
export const PLATE_CELLS = PCOLS * PROWS;

// ---- instanced fleet renderer: any number of vehicles of any models in ~5 draw calls per model ---------
export class FleetBatch {
  constructor(capacity = 40) {
    this.group = new THREE.Group();
    this.cap = capacity;
    this.per = {};
    this.d = new THREE.Object3D();
    this.c = new THREE.Color();
    this.mP = new THREE.Matrix4(); this.mG = new THREE.Matrix4();
    const mk = (geo, mat, n, color) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
      if (color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      this.group.add(m); return m;
    };
    MODEL_KEYS.forEach((k) => {
      const g = modelGeometry(k);
      this.per[k] = { paint: mk(g.paint, MATS.paint, capacity, true), fixed: mk(g.fixed, MATS.fixed, capacity), glass: mk(g.glass, MATS.glass, capacity) };
      this.per[k].glass.castShadow = false;
      if (g.decal) { this.per[k].decal = mk(g.decal, decalMaterial(k), capacity); this.per[k].decal.castShadow = false; }
      const nd = (MODELS[k].doors || []).length;
      if (nd) { this.per[k].doorP = mk(UNIT_BOX, MATS.paint, capacity * nd, true); this.per[k].doorG = mk(UNIT_BOX, MATS.glass, capacity * nd); this.per[k].doorG.castShadow = false; }
    });
    this.tyres = mk(TYRE_GEO, MATS.tyre, capacity * 6);
    this.rims = mk(RIM_GEO, MATS.rim, capacity * 6);
    const pg = PLATE_GEO.clone();
    this.cells = new Float32Array(capacity * 2);
    pg.setAttribute('aCell', new THREE.InstancedBufferAttribute(this.cells, 1));
    this.plates = mk(pg, plateMaterial(), capacity * 2);
    this.plates.castShadow = false;
    // glowing lamps: brake lights, blinking indicators, headlights at night
    this.glow = mk(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), capacity * 8, true);
    this.glow.castShadow = this.glow.receiveShadow = false;
    this.lampT = 0;
  }
  // items: [{ model, x, z, h, color, plate (int), y?, pitch? }]
  update(items, opts = {}) {
    const { d, c } = this;
    const cnt = {};
    let w = 0, pl = 0, gl = 0;
    this.lampT += 1 / 60;
    const blinkOn = Math.floor(this.lampT * 1.6) % 2 === 0, night = !!opts.night;
    const lamp = (base, L, rear, col) => {
      if (gl >= this.cap * 8) return;
      d.position.set(L.x, L.y, L.z); d.rotation.set(0, rear ? Math.PI : 0, 0); d.scale.set(L.sx, L.sy, 1); d.updateMatrix(); d.matrix.premultiply(base);
      this.glow.setMatrixAt(gl, d.matrix); this.glow.setColorAt(gl, c.set(col)); gl++;
    };
    for (const it of items) {
      const M = MODELS[it.model];
      if (!M) continue;
      const set = this.per[it.model];
      const i = cnt[it.model] || 0;
      if (i >= this.cap) continue;
      cnt[it.model] = i + 1;
      d.position.set(it.x, it.y || 0, it.z); d.rotation.set(it.pitch || 0, it.h, 0, 'YXZ'); d.scale.set(1, 1, 1); d.updateMatrix();
      set.paint.setMatrixAt(i, d.matrix); set.fixed.setMatrixAt(i, d.matrix); set.glass.setMatrixAt(i, d.matrix);
      set.paint.setColorAt(i, c.set(it.color || M.colors[0]));
      if (set.decal) set.decal.setMatrixAt(i, d.matrix);
      const base = d.matrix.clone();
      if (set.doorP) M.doors.forEach((door, k) => {
        const j = i * M.doors.length + k;
        doorMatrices(door, it.doors || 0, base, this.mP, this.mG);
        set.doorP.setMatrixAt(j, this.mP); set.doorG.setMatrixAt(j, this.mG); set.doorP.setColorAt(j, c.set(it.color || M.colors[0]));
      });
      for (const [wx, wz, r, ww] of M.wheels) {
        if (w >= this.cap * 6) break;
        d.position.set(wx, r, wz); d.rotation.set(it.spin || 0, 0, 0); d.scale.set(ww, r, r); d.updateMatrix();
        d.matrix.premultiply(base);
        this.tyres.setMatrixAt(w, d.matrix); this.rims.setMatrixAt(w, d.matrix); w++;
      }
      const LM = modelLamps(it.model);
      if (it.brake) LM.tail.forEach((L) => lamp(base, L, true, '#ff1a1a'));
      if (it.blink && blinkOn) LM.ind.forEach((L) => { if (Math.sign(L.x) === Math.sign(it.blink)) lamp(base, L, L.z < 0, '#ffa31a'); });
      if (night) { LM.head.forEach((L) => lamp(base, L, false, '#fff3c4')); if (!it.brake) LM.tail.forEach((L) => lamp(base, L, true, '#7a0a0a')); }
      M.plates.forEach((pz, k) => {
        if (pl >= this.cap * 2 || pz == null) return;
        d.position.set(0, M.plateY || 0.42, pz + (k ? -0.01 : 0.01)); d.rotation.set(0, k ? Math.PI : 0, 0); d.scale.set(1, 1, 1); d.updateMatrix();
        d.matrix.premultiply(base);
        this.plates.setMatrixAt(pl, d.matrix); this.cells[pl] = (it.plate ?? 0) % PLATE_CELLS; pl++;
      });
    }
    MODEL_KEYS.forEach((k) => {
      const set = this.per[k], n = cnt[k] || 0;
      ['paint', 'fixed', 'glass', 'decal'].forEach((r) => { if (!set[r]) return; set[r].count = n; set[r].instanceMatrix.needsUpdate = true; });
      if (set.paint.instanceColor) set.paint.instanceColor.needsUpdate = true;
      if (set.doorP) { const nd = MODELS[k].doors.length; set.doorP.count = set.doorG.count = n * nd; set.doorP.instanceMatrix.needsUpdate = true; set.doorG.instanceMatrix.needsUpdate = true; set.doorP.instanceColor.needsUpdate = true; }
    });
    this.tyres.count = this.rims.count = w; this.tyres.instanceMatrix.needsUpdate = true; this.rims.instanceMatrix.needsUpdate = true;
    this.plates.count = pl; this.plates.instanceMatrix.needsUpdate = true; this.plates.geometry.attributes.aCell.needsUpdate = true;
    this.glow.count = gl; this.glow.instanceMatrix.needsUpdate = true; if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true;
  }
  dispose() { this.group.traverse((o) => o.isInstancedMesh && o.dispose()); }
}
