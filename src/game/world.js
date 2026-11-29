// Deterministic scenery (trees, rocks, dunes) + static colliders for physics.
import { GOVERNORATES } from '../data/governorates.js';
import { PLACES, isLand, govIndexAt } from '../data/geo.js';
import { distToRoad } from '../data/roads.js';
import { LANDMARKS, inWater } from '../three/landmarks.js';
import { MONUMENT_SITES } from '../data/monumentSites.js';
import { MEDIAN, INFRA_SOLIDS } from '../data/trafficNet.js';
import { VENUE_SOLIDS, venueAt } from '../data/venues.js';

export const DECOR_CELL = 40;
const DENSITY = { north: 9, coast: 4, steppe: 3, desert: 2, oasis: 5 };
const MIX = {
  north: [['olive', 0.35], ['cypress', 0.25], ['bush', 0.3], ['rock', 0.1]],
  coast: [['palm', 0.3], ['olive', 0.35], ['bush', 0.25], ['rock', 0.1]],
  steppe: [['olive', 0.45], ['bush', 0.3], ['rock', 0.25]],
  desert: [['rock', 0.35], ['dune', 0.45], ['palm', 0.05], ['bush', 0.15]],
  oasis: [['palm', 0.55], ['bush', 0.25], ['rock', 0.1], ['dune', 0.1]],
};
const COLR = { olive: 0.8, cypress: 0.6, palm: 0.6, rock: 1.0, bush: 0, dune: 0 };

function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return h;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const cache = new Map();
export function decorCell(i, j) {
  const key = i * 100000 + j;
  let v = cache.get(key);
  if (v) return v;
  v = [];
  const r = rng(hash2(i, j));
  const cx = (i + 0.5) * DECOR_CELL, cz = (j + 0.5) * DECOR_CELL;
  if (isLand(cx, cz)) {
    const gi = govIndexAt(cx, cz);
    const biome = GOVERNORATES[gi].biome;
    const n = DENSITY[biome] + (GOVERNORATES[gi].id === 'jendouba' ? 6 : 0);
    const places = PLACES[gi];
    const groves = ['sfax', 'sousse', 'mahdia', 'monastir', 'kairouan', 'sidibouzid', 'nabeul', 'zaghouan', 'manouba', 'beja'];
    if (groves.includes(GOVERNORATES[gi].id) && r() < 0.38) {
      // a planted olive grove: regular rows, slightly jittered
      const sp = 8 + r() * 2;
      for (let gx = 4; gx < DECOR_CELL; gx += sp) for (let gz = 4; gz < DECOR_CELL; gz += sp) {
        const x = i * DECOR_CELL + gx + (r() - 0.5), z = j * DECOR_CELL + gz + (r() - 0.5);
        if (distToRoad(x, z) < 12 || !isLand(x, z) || inWater(x, z) || venueAt(x, z, 4) || places.some((p) => Math.hypot(p.x - x, p.z - z) < 120) || MONUMENT_SITES.some((m) => Math.hypot(m.x - x, m.z - z) < 36)) continue;
        v.push({ t: 'olive', x, z, s: 0.9 + r() * 0.25, ry: r() * 6.28, r: 0.7 });
      }
    } else for (let k = 0; k < n; k++) {
      const x = i * DECOR_CELL + r() * DECOR_CELL, z = j * DECOR_CELL + r() * DECOR_CELL;
      let roll = r(), t = MIX[biome][0][0];
      for (const [name, w] of MIX[biome]) { if (roll < w) { t = name; break; } roll -= w; }
      const s = t === 'dune' ? 10 + r() * 16 : 0.8 + r() * 0.6;
      if (distToRoad(x, z) < (t === 'dune' ? 30 : 12)) continue;
      if (places.some((p) => Math.hypot(p.x - x, p.z - z) < 120)) continue;
      if (MONUMENT_SITES.some((m) => Math.hypot(m.x - x, m.z - z) < 36)) continue;
      if (!isLand(x, z) || inWater(x, z, t === 'dune' ? 20 : 2) || venueAt(x, z, t === 'dune' ? 30 : 4)) continue;
      v.push({ t, x, z, s, ry: r() * Math.PI * 2, r: COLR[t] * s });
    }
  }
  if (cache.size > 6000) cache.clear();
  cache.set(key, v);
  return v;
}

// ---- static colliders (landmarks + monument plazas) in a spatial hash
const CELL = 40;
const grid = new Map();
const PLAZAS = MONUMENT_SITES.map((m) => ({ colliders: [{ x: m.x, z: m.z, r: 13.4 }] }));
PLAZAS.push({ colliders: MEDIAN.map((p) => ({ x: p.x, z: p.z, r: 0.7 })) });
PLAZAS.push({ colliders: INFRA_SOLIDS });
PLAZAS.push({ colliders: VENUE_SOLIDS });
[...LANDMARKS, ...PLAZAS].forEach((l) => l.colliders.forEach((c) => {
  // inflate by the car radius (+ margin) so a car in a neighbouring cell still sees this obstacle
  const m = c.r + 3;
  const x0 = Math.floor((c.x - m) / CELL), x1 = Math.floor((c.x + m) / CELL);
  const z0 = Math.floor((c.z - m) / CELL), z1 = Math.floor((c.z + m) / CELL);
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const k = gx * 100000 + gz;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(c);
  }
}));

const out = [];
export function collidersNear(x, z) {
  out.length = 0;
  const list = grid.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL));
  if (list) out.push(...list);
  const di = Math.floor(x / DECOR_CELL), dj = Math.floor(z / DECOR_CELL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const d of decorCell(di + a, dj + b)) if (d.r > 0) out.push(d);
  }
  return out;
}
