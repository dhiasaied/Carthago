// Geography: projection, Tunisia outline, governorate tessellation and spatial lookups.
// World units: x = east, z = south. 1° latitude = 1000 units.
import { Delaunay } from 'd3-delaunay';
import polygonClipping from 'polygon-clipping';
import { GOVERNORATES } from './governorates.js';

export const K = 1000;
const LON0 = 9.5;
const LAT0 = 34;
const COS = Math.cos((34 * Math.PI) / 180);

export const toWorld = (lon, lat) => [(lon - LON0) * K * COS, -(lat - LAT0) * K];
export const toLonLat = (x, z) => [x / (K * COS) + LON0, -z / K + LAT0];

// Mainland outline [lon, lat] (simplified, clockwise from the Algerian border at Tabarka).
const MAINLAND = [
  [8.62, 36.94], [8.76, 36.97], [8.95, 37.0], [9.1, 37.08], [9.22, 37.22], [9.4, 37.22], [9.6, 37.27], [9.75, 37.36],
  [9.87, 37.34], [9.89, 37.28], [9.95, 37.26], [10.12, 37.24], [10.21, 37.21], [10.26, 37.15], [10.21, 37.06],
  [10.24, 36.98], [10.3, 36.93], [10.37, 36.89], [10.35, 36.83], [10.31, 36.78], [10.36, 36.73], [10.45, 36.73],
  [10.6, 36.81], [10.75, 36.93], [10.95, 37.08], [11.06, 37.09], [11.13, 36.95], [11.13, 36.85], [11.0, 36.7],
  [10.86, 36.55], [10.74, 36.44], [10.61, 36.38], [10.53, 36.3], [10.48, 36.15], [10.53, 36.0], [10.63, 35.86],
  [10.76, 35.8], [10.84, 35.81], [10.88, 35.72], [11.01, 35.65], [11.09, 35.52], [11.06, 35.42], [11.13, 35.24],
  [11.06, 35.1], [10.91, 34.9], [10.78, 34.72], [10.61, 34.55], [10.41, 34.42], [10.1, 34.25], [10.03, 34.1],
  [10.12, 33.9], [10.31, 33.75], [10.5, 33.66], [10.72, 33.61], [10.9, 33.63], [11.06, 33.61], [11.16, 33.45],
  [11.13, 33.3], [11.3, 33.2], [11.57, 33.17], [11.53, 32.75], [11.45, 32.4], [11.0, 32.18], [10.6, 31.95],
  [10.28, 31.72], [10.15, 31.45], [10.25, 31.05], [10.0, 30.8], [9.75, 30.55], [9.53, 30.23], [9.35, 30.9],
  [9.15, 31.5], [9.05, 32.1], [8.6, 32.45], [8.3, 32.65], [7.95, 33.1], [7.7, 33.4], [7.52, 33.8], [7.5, 34.1],
  [7.75, 34.25], [8.0, 34.5], [8.25, 34.65], [8.28, 34.95], [8.3, 35.25], [8.38, 35.6], [8.3, 35.95], [8.31, 36.3],
  [8.38, 36.45], [8.2, 36.55], [8.43, 36.75], [8.58, 36.9],
];
const DJERBA = [[10.74, 33.91], [10.92, 33.91], [11.05, 33.83], [11.08, 33.7], [10.98, 33.62], [10.85, 33.64], [10.71, 33.72], [10.71, 33.84]];
const KERKENNAH = [[11.0, 34.65], [11.1, 34.76], [11.3, 34.86], [11.37, 34.8], [11.22, 34.66], [11.08, 34.59]];

const proj = (ring) => ring.map(([lon, lat]) => toWorld(lon, lat));
export const LAND = [proj(MAINLAND), proj(DJERBA), proj(KERKENNAH)];

export const BOUNDS = (() => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  LAND.flat().forEach(([x, z]) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  });
  return { minX, maxX, minZ, maxZ, w: maxX - minX, h: maxZ - minZ };
})();

export function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export const isLand = (x, z) => LAND.some((r) => pointInRing(x, z, r));

// ---- Governorate tessellation: Voronoi of seeds, clipped to the land, unioned per governorate.
const SEEDS = [];
GOVERNORATES.forEach((g, gi) => g.seeds.forEach(([lon, lat]) => SEEDS.push({ gi, p: toWorld(lon, lat) })));

const delaunay = Delaunay.from(SEEDS.map((s) => s.p));
const voronoi = delaunay.voronoi([BOUNDS.minX - 500, BOUNDS.minZ - 500, BOUNDS.maxX + 500, BOUNDS.maxZ + 500]);
const landMulti = LAND.map((r) => [[...r, r[0]]]);

const cellsByGov = GOVERNORATES.map(() => []);
SEEDS.forEach((s, i) => {
  const cell = voronoi.cellPolygon(i);
  if (cell) cellsByGov[s.gi].push([cell]);
});

export const GOV_SHAPES = GOVERNORATES.map((g, gi) => {
  const unioned = polygonClipping.union(...cellsByGov[gi]);
  const clipped = polygonClipping.intersection(unioned, landMulti);
  // centroid (area weighted, largest polygon)
  let best = null, bestA = 0;
  clipped.forEach((poly) => {
    const a = Math.abs(ringArea(poly[0]));
    if (a > bestA) { bestA = a; best = poly[0]; }
  });
  const c = best ? ringCentroid(best) : toWorld(g.seeds[0][0], g.seeds[0][1]);
  return { id: g.id, polys: clipped, centroid: c, area: bestA };
});

function ringArea(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}
function ringCentroid(r) {
  let cx = 0, cz = 0, a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    cx += (r[j][0] + r[i][0]) * f; cz += (r[j][1] + r[i][1]) * f; a += f;
  }
  a *= 0.5;
  return [cx / (6 * a), cz / (6 * a)];
}

// Nearest seed = same answer as the Voronoi map, so the HUD and the map always agree.
export function govIndexAt(x, z) {
  const i = delaunay.find(x, z);
  return SEEDS[i].gi;
}
export function govAt(x, z) {
  if (!isLand(x, z)) return null;
  return GOVERNORATES[govIndexAt(x, z)];
}

// Move a point onto land, inside its governorate (coastal places in a simplified outline).
export function clampToGov(x, z, gi, inset = 25) {
  const target = GOV_SHAPES[gi].centroid;
  let px = x, pz = z;
  for (let k = 0; k < 60; k++) {
    if (isLand(px, pz) && govIndexAt(px, pz) === gi) break;
    px += (target[0] - px) * 0.06; pz += (target[1] - pz) * 0.06;
  }
  // push a bit further inland
  const dx = target[0] - px, dz = target[1] - pz, d = Math.hypot(dx, dz) || 1;
  const step = Math.min(inset, d * 0.5);
  const nx = px + (dx / d) * step, nz = pz + (dz / d) * step;
  if (isLand(nx, nz) && govIndexAt(nx, nz) === gi) return [nx, nz];
  return [px, pz];
}

// Projected places (on land) for each governorate.
export const PLACES = GOVERNORATES.map((g, gi) =>
  g.places.map((p) => {
    const [x, z] = toWorld(p.lon, p.lat);
    const [cx, cz] = clampToGov(x, z, gi, 18);
    return { ...p, x: cx, z: cz, gov: g.id };
  })
);

export const ringToPath = (ring) => 'M' + ring.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join('L') + 'Z';
export const polysToPath = (polys) => polys.map((poly) => poly.map(ringToPath).join('')).join('');
