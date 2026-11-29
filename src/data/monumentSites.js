// Where each governorate's monument stands: beside the main road, just inside the governorate
// boundary on the approach from Tunis (for Tunis itself: the entrance nearest the capital).
// Sites are kept clear of the asphalt, towns, landmarks, mission checkpoints and each other.
import { GOVERNORATES } from './governorates.js';
import { PLACES, isLand, govIndexAt } from './geo.js';
import { ROADS, ROAD_NODES, distToRoad } from './roads.js';
import { LANDMARKS, pruneGroups } from '../three/landmarks.js';
import { ALL_MISSIONS } from './missions.js';

const govAt = (x, z) => (isLand(x, z) ? govIndexAt(x, z) : -1);
const TUNIS = ROAD_NODES.tunis;

// sample every road and record where it crosses INTO each governorate
const entries = GOVERNORATES.map(() => []);
for (const r of ROADS) {
  [r.pts, [...r.pts].reverse()].forEach((pts) => {
    let prev = null, pg = -2;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 8));
      for (let k = 0; k < n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const g = govAt(x, z);
        if (prev && g >= 0 && pg >= 0 && g !== pg) {
          entries[g].push({ x, z, dx: (bx - ax) / L, dz: (bz - az) / L, from: prev, pts, i });
        }
        prev = { x, z }; pg = g;
      }
    }
  });
}

const checkpoints = [];
ALL_MISSIONS.forEach((m) => { m.checkpoints.forEach((c) => checkpoints.push(c)); (m.items || []).forEach((c) => checkpoints.push(c)); checkpoints.push(m.start); });
// landmark colliders in a coarse grid for fast lookups
const LC = 40, lgrid = new Map();
LANDMARKS.forEach((l) => l.colliders.forEach((c) => {
  const k = Math.floor(c.x / LC) + ',' + Math.floor(c.z / LC);
  if (!lgrid.has(k)) lgrid.set(k, []);
  lgrid.get(k).push(c);
}));
function nearCol(x, z, pad) {
  const i = Math.floor(x / LC), j = Math.floor(z / LC);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const list = lgrid.get(i + a + ',' + (j + b));
    if (list) for (const c of list) if (Math.hypot(c.x - x, c.z - z) < c.r + pad) return true;
  }
  return false;
}
const allPlaces = PLACES.flat();
// checkpoints bucketed like the colliders (40-unit cells, checked 3×3 -> covers the 40-unit clearance)
const cgrid = new Map();
checkpoints.forEach((c) => { const k = Math.floor(c.x / 40) + ',' + Math.floor(c.z / 40); if (!cgrid.has(k)) cgrid.set(k, []); cgrid.get(k).push(c); });

// constraints relax step by step for small, dense governorates (Tunis, Ariana, Monastir…)
const LEVELS = [[95, 32, 24, 18], [60, 22, 22, 14], [40, 16, 20, 10], [26, 12, 19, 4], [0, 8, 19, -1]];
let LV = LEVELS[0];
function ok(x, z, gi, chosen) {
  const [placeD, cpD, roadD, lmD] = LV;
  if (govAt(x, z) !== gi) return false;
  if (distToRoad(x, z) < roadD) return false;
  if (chosen.some((s) => Math.hypot(s.x - x, s.z - z) < 120)) return false;
  for (let a = 0; a < 8; a++) if (!isLand(x + Math.cos(a * 0.785) * 15, z + Math.sin(a * 0.785) * 15)) return false;
  if (placeD && allPlaces.some((p) => Math.hypot(p.x - x, p.z - z) < placeD)) return false;
  // a checkpoint ring must never overlap the plaza (r 13.4), whatever the relaxation level
  {
    const i = Math.floor(x / LC), j = Math.floor(z / LC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = cgrid.get(i + a + ',' + (j + b));
      if (list && list.some((c) => Math.hypot(c.x - x, c.z - z) < Math.max(cpD, 13.4 + (c.r || 6) + 4))) return false;
    }
  }
  if (lmD >= 0 && nearCol(x, z, lmD)) return false;
  return true;
}

export function walk(pts, i, x, z, dist) {
  let px = x, pz = z, k = i + 1, left = dist, dx = 0, dz = 1;
  while (k < pts.length) {
    const [bx, bz] = pts[k];
    const L = Math.hypot(bx - px, bz - pz);
    if (L > 1e-6) { dx = (bx - px) / L; dz = (bz - pz) / L; }
    if (L >= left) return { x: px + dx * left, z: pz + dz * left, dx, dz };
    left -= L; px = bx; pz = bz; k++;
  }
  return { x: px, z: pz, dx, dz };
}

export const MONUMENT_SITES = [];
GOVERNORATES.forEach((g, gi) => {
  let list = entries[gi];
  const cap = PLACES[gi][0];
  // rank entrances: from Tunis for every governorate, the one nearest the capital for Tunis itself
  list = [...list].sort((a, b) => (g.id === 'tunis'
    ? Math.hypot(a.x - cap.x, a.z - cap.z) - Math.hypot(b.x - cap.x, b.z - cap.z)
    : Math.hypot(a.from.x - TUNIS[0], a.from.z - TUNIS[1]) - Math.hypot(b.from.x - TUNIS[0], b.from.z - TUNIS[1])));
  let site = null;
  for (const lv of LEVELS) { LV = lv; if (site) break;
  outer: for (const e of list.length ? list : [{ x: cap.x, z: cap.z, dx: 1, dz: 0 }]) {
    for (let along = 45; along <= 420; along += 15) {
      // follow the real road polyline from the entrance (roads bend)
      const q = e.pts ? walk(e.pts, e.i, e.x, e.z, along) : { x: e.x + e.dx * along, z: e.z + e.dz * along, dx: e.dx, dz: e.dz };
      const rx = q.x, rz = q.z;
      for (const side of [1, -1]) for (const off of [30, 36, 44, 54, 66, 80]) {
        // the right-hand side of the direction of travel first
        const x = rx - q.dz * off * side, z = rz + q.dx * off * side;
        if (distToRoad(x, z) < off - 8) continue; // another road passes closer: skip
        if (ok(x, z, gi, MONUMENT_SITES)) {
          const h = Math.atan2(rx - x, rz - z); // the sculpture faces the road
          site = { gov: g.id, gi, x, z, h, road: { x: rx, z: rz }, entry: e.pts ? e : null };
          break outer;
        }
      }
    }
  }
  }
  LV = LEVELS[LEVELS.length - 1];
  if (!site) {
    // dense governorate (Tunis): scan the whole territory for open ground beside a road
    let best = null, bs = Infinity;
    const xs = [], zs = [];
    for (const e of list) { xs.push(e.x); zs.push(e.z); }
    for (let x = cap.x - 220; x <= cap.x + 220; x += 6) for (let z = cap.z - 220; z <= cap.z + 220; z += 6) {
      if (!ok(x, z, gi, MONUMENT_SITES)) continue;
      const dr = distToRoad(x, z);
      if (!Number.isFinite(dr)) continue;
      const score = Math.abs(dr - 28) + Math.min(...list.map((e) => Math.hypot(e.x - x, e.z - z))) * 0.05;
      if (score < bs) { bs = score; best = { x, z }; }
    }
    if (best) {
      // nearest point on the road network gives the facing direction and the GPS approach
      let rp = null, rd = Infinity;
      for (const r of ROADS) for (const [px, pz] of r.pts) { const d = Math.hypot(px - best.x, pz - best.z); if (d < rd) { rd = d; rp = { x: px, z: pz }; } }
      const dx = rp.x - best.x, dz = rp.z - best.z, d = Math.hypot(dx, dz) || 1;
      const road = { x: best.x + (dx / d) * Math.min(d, distToRoad(best.x, best.z)), z: best.z + (dz / d) * Math.min(d, distToRoad(best.x, best.z)) };
      const ent = [...list].sort((p, q) => Math.hypot(p.x - best.x, p.z - best.z) - Math.hypot(q.x - best.x, q.z - best.z))[0] || null;
      site = { gov: g.id, gi, x: best.x, z: best.z, h: Math.atan2(road.x - best.x, road.z - best.z), road, entry: ent };
    }
  }
  if (!site) {
    // fallback: open ground near the capital
    for (let r = 120; r < 600 && !site; r += 30) for (let a = 0; a < 16 && !site; a++) {
      const x = cap.x + Math.cos(a * 0.39) * r, z = cap.z + Math.sin(a * 0.39) * r;
      if (ok(x, z, gi, MONUMENT_SITES)) site = { gov: g.id, gi, x, z, h: 0, road: { x: cap.x, z: cap.z } };
    }
  }
  if (!site) { console.warn("no monument site", g.id, list.length); site = { gov: g.id, gi, x: cap.x, z: cap.z, h: 0, road: { x: cap.x + 30, z: cap.z } }; }
  const dx = site.road.x - site.x, dz = site.road.z - site.z, d = Math.hypot(dx, dz) || 1;
  site.souvenir = { x: site.x + (dx / d) * 16, z: site.z + (dz / d) * 16 };
  MONUMENT_SITES.push(site);
});
// the plaza replaces any houses or trees standing on its footprint
MONUMENT_SITES.forEach((st) => LANDMARKS.forEach((l) => {
  if (Math.hypot(l.x - st.x, l.z - st.z) > 260) return;
  const near = (o, r) => Math.hypot(o.x - st.x, o.z - st.z) <= r;
  // whole structures go (a house leaves no roof, a palm leaves no crown behind)
  pruneGroups(l, (e, kind) => kind === 'bld' ? near(e, 18 + Math.max(e.w, e.d) / 2)
    : kind === 'prim' ? e.g !== 'peak' && e.g !== 'disc' && near(e, 17 + Math.max(e.sx, e.sz) / 2)
    : kind === 'sign' ? near(e, 18) : e.r <= 40 && near(e, 15 + e.r), 'monument');
}));
export const SITE_BY_GOV = Object.fromEntries(MONUMENT_SITES.map((s) => [s.gov, s]));
