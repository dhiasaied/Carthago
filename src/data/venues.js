// Everyday Tunisia: traditional souks, taxi ranks, shared-taxi (taxi collectif) stations, bus stations,
// louage stations and supermarkets, distributed over the 24 governorates. Every venue is a roadside lot
// facing a road (so GPS and traffic reach it), on land, clear of monuments, tolls, checkpoints, junctions
// and mission rings. Landmark structures standing on a venue's footprint are removed whole.
import { GOVERNORATES } from './governorates.js';
import { PLACES, isLand, govIndexAt } from './geo.js';
import { ROADS, distToRoad, ROAD_WIDTH } from './roads.js';
import { ALL_MISSIONS } from './missions.js';
import { MONUMENT_SITES } from './monumentSites.js';
import { TOLLS, CHECKPOINTS, JUNCTIONS, CROSSINGS, CLOSURE_SITES } from './trafficNet.js';
import { LANDMARKS, pruneGroups, inWater } from '../three/landmarks.js';
import { obbOf, obbOverlap } from '../three/worldQA.js';

// ---- brands (names as seen on Tunisian high streets; colours approximate, no logos reproduced)
export const BRANDS = {
  carrefour: { name: 'Carrefour', ar: 'كارفور', size: 'hyper', bg: '#ffffff', fg: '#1d4fa0', accent: '#e2001a', tag: ['Hypermarket', 'مغازة كبرى'] },
  geant: { name: 'Géant', ar: 'جيان', size: 'hyper', bg: '#e2231a', fg: '#ffffff', accent: '#ffd400', tag: ['Hypermarket', 'مغازة كبرى'] },
  monoprix: { name: 'monoprix', ar: 'مونوبري', size: 'super', bg: '#e1001a', fg: '#ffffff', accent: '#ffffff', tag: ['Supermarket', 'فضاء تجاري'] },
  mg: { name: 'MG', ar: 'المغازة العامة', size: 'super', bg: '#0b7a3e', fg: '#ffffff', accent: '#f6c400', tag: ['General store', 'المغازة العامة'] },
  promogro: { name: 'Promogro', ar: 'بروموغرو', size: 'super', bg: '#1d3f8f', fg: '#ffffff', accent: '#f39200', tag: ['Wholesale & retail', 'بيع بالجملة والتفصيل'] },
  aziza: { name: 'Aziza', ar: 'عزيزة', size: 'mini', bg: '#f39200', fg: '#ffffff', accent: '#00843d', tag: ['Proximity store', 'متجر قرب'] },
  founa: { name: 'Founa', ar: 'فونة', size: 'super', bg: '#6a2c91', fg: '#ffffff', accent: '#f6c400', tag: ['Supermarket', 'فضاء تجاري'] },
};
// petrol station brands seen across Tunisia (names identify the brand; colours approximate, no logos)
export const FUEL_BRANDS = {
  shell: { name: 'Shell', ar: 'شل', bg: '#ffd500', fg: '#d52b1e', accent: '#d52b1e' },
  ola: { name: 'OLA Energy', ar: 'أولا إنرجي', bg: '#00843d', fg: '#ffffff', accent: '#f39200' },
  agil: { name: 'AGIL', ar: 'عجيل', bg: '#0057a8', fg: '#ffffff', accent: '#ffd200' },
  total: { name: 'TotalEnergies', ar: 'توتال إنرجيز', bg: '#ffffff', fg: '#e2001a', accent: '#0a5aa8' },
  staroil: { name: 'STAROIL', ar: 'ستار أويل', bg: '#c8102e', fg: '#ffffff', accent: '#1d3f8f' },
};
const FUEL_ORDER = ['agil', 'shell', 'total', 'ola', 'staroil'];
// footprint per kind: w along the road, d away from it (includes forecourt / parking)
export const SIZES = {
  souk: { w: 74, d: 22 }, taxi: { w: 46, d: 26 }, collectif: { w: 46, d: 26 }, bus: { w: 60, d: 40 }, louage: { w: 64, d: 46 },
  hyper: { w: 74, d: 72 }, super: { w: 46, d: 46 }, mini: { w: 22, d: 28 }, barber: { w: 16, d: 18 }, fuel: { w: 48, d: 36 },
};
const BIG = ['tunis', 'ariana', 'benarous', 'sousse', 'sfax', 'nabeul', 'monastir', 'bizerte'];
const MEDINAS = ['tunis', 'sousse', 'sfax', 'kairouan', 'nabeul', 'bizerte', 'mahdia', 'monastir', 'medenine', 'tozeur', 'gabes', 'kef', 'beja', 'gafsa', 'tataouine', 'kebili'];
const PLAN = [];
GOVERNORATES.forEach((g) => {
  const big = BIG.includes(g.id);
  PLAN.push([g.id, 'louage', 0], [g.id, 'bus', 0], [g.id, 'taxi', 0], [g.id, 'collectif', 1]);
  if (MEDINAS.includes(g.id)) PLAN.push([g.id, 'souk', 0]);
  PLAN.push([g.id, 'store', 0, 'aziza'], [g.id, 'store', 1, 'aziza']);
  PLAN.push([g.id, 'store', 0, 'mg']);
  PLAN.push([g.id, 'barber', 0]);
  // two petrol stations per governorate, brands rotating so every brand is present in every region
  const gi = GOVERNORATES.indexOf(g);
  PLAN.push([g.id, 'fuel', 0, FUEL_ORDER[(gi * 2) % 5]], [g.id, 'fuel', 1, FUEL_ORDER[(gi * 2 + 1) % 5]]);
  if (big || ['kairouan', 'gabes', 'medenine', 'mahdia', 'kasserine', 'gafsa', 'beja', 'jendouba'].includes(g.id)) PLAN.push([g.id, 'store', 2, 'monoprix']);
});
[['tunis', 'carrefour', 5], ['sousse', 'carrefour', 2], ['sfax', 'carrefour', 0], ['nabeul', 'carrefour', 1], ['benarous', 'geant', 0], ['sousse', 'geant', 3],
  ['tunis', 'promogro', 1], ['ariana', 'promogro', 0], ['sfax', 'promogro', 2], ['monastir', 'promogro', 0],
  ['sousse', 'founa', 4], ['sfax', 'founa', 3], ['gabes', 'founa', 1], ['medenine', 'founa', 0], ['kairouan', 'founa', 1]].forEach(([g, b, pi]) => PLAN.push([g, 'store', pi, b]));

const TYPE_NAME = {
  souk: ['Souk', 'السوق'], taxi: ['Taxi rank', 'محطة التاكسي'], collectif: ['Shared-taxi station', 'محطة التاكسي الجماعي'],
  bus: ['Bus station', 'محطة الحافلات'], louage: ['Louage station', 'محطة اللواج'], barber: ['Barber shop', 'حلّاق'], fuel: ['Petrol station', 'محطة بنزين'],
};

// ---- placement ---------------------------------------------------------------------------------
const HALF_ROAD = ROAD_WIDTH / 2;
const avoid = [];
MONUMENT_SITES.forEach((m) => avoid.push([m.x, m.z, 34]));
TOLLS.forEach((t) => avoid.push([t.x, t.z, 58]));
CHECKPOINTS.forEach((c) => { avoid.push([c.x - c.fx * 12, c.z - c.fz * 12, 32]); avoid.push([c.x - c.fx * 60, c.z - c.fz * 60, 32]); });
JUNCTIONS.forEach((j) => avoid.push([j.x, j.z, 31]));
CROSSINGS.forEach((c) => avoid.push([c.x, c.z, 25]));
CLOSURE_SITES.forEach((c) => { const r = ROADS[c.ri]; const p = r.pts[Math.floor(r.pts.length / 2)]; avoid.push([p[0], p[1], 140]); });
// mission rings, hidden items and start spots may lie on an open lot, never on a solid structure
const MPTS = [];
ALL_MISSIONS.forEach((m) => { m.checkpoints.forEach((c) => MPTS.push([c.x, c.z, 3.5])); (m.items || []).forEach((c) => MPTS.push([c.x, c.z, 2.5])); MPTS.push([m.start.x, m.start.z, 4.5]); });
const MGRID = new Map();
MPTS.forEach((a) => { const k = Math.floor(a[0] / 50) * 100000 + Math.floor(a[1] / 50); if (!MGRID.has(k)) MGRID.set(k, []); MGRID.get(k).push(a); });
// exact no-go test: the few large zones are checked linearly, the many small mission rings via a 50 m grid
const BIGZ = avoid.filter((a) => a[2] > 30), SMALL = new Map();
avoid.filter((a) => a[2] <= 30).forEach((a) => { const k = Math.floor(a[0] / 50) * 100000 + Math.floor(a[1] / 50); if (!SMALL.has(k)) SMALL.set(k, []); SMALL.get(k).push(a); });
// distance from a point to an oriented rectangle (0 inside)
const rectDist = (o, x, z) => {
  const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z;
  const lx = Math.abs(dx * c - dz * s) - o.hw, lz = Math.abs(dx * s + dz * c) - o.hd;
  return Math.hypot(Math.max(0, lx), Math.max(0, lz));
};
const blocked = (o) => {
  const rad = Math.hypot(o.hw, o.hd);
  for (const [ax, az, r] of BIGZ) { const m = r + rad; if (Math.abs(ax - o.x) < m && Math.abs(az - o.z) < m && rectDist(o, ax, az) < r) return true; }
  const n = Math.ceil((rad + 30) / 50), ci = Math.floor(o.x / 50), cj = Math.floor(o.z / 50);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const list = SMALL.get((ci + i) * 100000 + (cj + j));
    if (list) for (const [ax, az, r] of list) if (rectDist(o, ax, az) < r) return true;
  }
  return false;
};
// landmark buildings per 30 m cell, to score how much a footprint would displace
const BGRID = new Map();
LANDMARKS.forEach((l) => l.blds.forEach((q) => { const k = Math.floor(q.x / 30) + ',' + Math.floor(q.z / 30); if (!BGRID.has(k)) BGRID.set(k, []); BGRID.get(k).push(obbOf(q)); }));
const displaced = (o) => {
  let n = 0;
  const r = Math.ceil(Math.max(o.hw, o.hd) / 30) + 1;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const list = BGRID.get((Math.floor(o.x / 30) + i) + ',' + (Math.floor(o.z / 30) + j));
    if (list) for (const b of list) if (obbOverlap(o, b, -2)) n++;
  }
  return n;
};

export const VENUES = [];
const placed = [], PGRID = new Map();
const nearPlaced = (x, z) => { const out = []; const ci = Math.floor(x / 150), cj = Math.floor(z / 150); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = PGRID.get((ci + i) * 100000 + cj + j); if (l) out.push(...l); } return out; };
function place(govId, type, pi, brand, stride = 30, reach = 1, ownGov = true, compact = 1) {
  const gi = GOVERNORATES.findIndex((g) => g.id === govId);
  const anchor = PLACES[gi][pi % PLACES[gi].length];
  const kind = type === 'store' ? BRANDS[brand].size : type;
  const BR = type === 'fuel' ? FUEL_BRANDS[brand] : type === 'store' ? BRANDS[brand] : null;
  const { w: w0, d: d0 } = SIZES[kind];
  const w = type === 'store' ? w0 : Math.round(w0 * compact), d = type === 'store' ? d0 : Math.round(d0 * compact);
  let best = null;
  const maxD = (kind === 'hyper' ? 2400 : 1500) * reach;
  // 1) cheap pass: every roadside spot with its lower-bound score, 2) evaluate best-first, stop early
  const cands = [];
  for (const r of ROADS) {
    const pts = r.pts;
    if (!pts.some(([x, z]) => Math.abs(x - anchor.x) < maxD + 400 && Math.abs(z - anchor.z) < maxD + 400)) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 1) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let s = 0; s < L; s += stride) {
        const px = ax + dx * s, pz = az + dz * s;
        const dist = Math.hypot(px - anchor.x, pz - anchor.z);
        if (dist < 70 || dist > maxD) continue;
        for (const side of [1, -1]) cands.push({ px, pz, nx: -dz * side, nz: dx * side, lb: dist * 0.05 + (r.auto ? 400 : 0) });
      }
    }
  }
  cands.sort((a, b) => a.lb - b.lb);
  for (const c of cands) {
    if (best && c.lb >= best.score) break;
    const { px, pz, nx, nz, lb } = c;
    const off = HALF_ROAD + 3 + d / 2;
    const cx = px + nx * off, cz = pz + nz * off;
    const h = Math.atan2(-nx, -nz);                          // local +z faces the road
    const o = { x: cx, z: cz, hw: w / 2, hd: d / 2, ry: h };
    if (nearPlaced(cx, cz).some((p) => obbOverlap(o, p, -6))) continue;
    if (ownGov && govIndexAt(cx, cz) !== gi) continue;                // inside its own governorate
    if (blocked(o)) continue;
    // whole footprint on land and off every road (the front edge may touch this road's verge)
    let ok = true;
    const pts9 = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const lx = a * w / 2, lz = b * d / 2;
      pts9.push([cx + lx * Math.cos(h) + lz * Math.sin(h), cz - lx * Math.sin(h) + lz * Math.cos(h)]);
    }
    for (const [qx, qz] of pts9) if (distToRoad(qx, qz) < HALF_ROAD + 2.5) { ok = false; break; }
    if (ok) for (const [qx, qz] of pts9) if (!isLand(qx, qz) || inWater(qx, qz, 2)) { ok = false; break; }
    if (ok) {
      // no mission point on (or right against) one of this layout's solid structures
      const tmp = { type, kind, x: cx, z: cz, h, w, d };
      const solids = venueSolids(tmp);
      const n = Math.ceil((Math.hypot(w, d) / 2 + 10) / 50), ci = Math.floor(cx / 50), cj = Math.floor(cz / 50);
      for (let i = -n; i <= n && ok; i++) for (let j = -n; j <= n && ok; j++) {
        const list = MGRID.get((ci + i) * 100000 + (cj + j));
        if (list) for (const [mx, mz, r] of list) {
          if (rectDist(o, mx, mz) > r) continue;
          if (solids.some((c) => (c.box ? rectDist(c, mx, mz) : Math.max(0, Math.hypot(c.x - mx, c.z - mz) - c.r)) < r)) { ok = false; break; }
        }
      }
    }
    if (!ok) continue;
    const score = displaced(o) * 40 + lb;
    if (!best || score < best.score) best = { score, x: cx, z: cz, h, o, road: [px, pz], nx, nz };
  }
  if (!best) return null;
  best.displaced = displaced(best.o);
  const id = brand ? `${type}:${govId}:${brand}${pi ? `-${pi}` : ""}` : `${type}:${govId}:${pi}`;
  const name = BR ? [`${BR.name} ${anchor.name}`, `${BR.ar} ${anchor.name}`] : TYPE_NAME[type];
  const fx = -best.nx, fz = -best.nz;
  const v = { id, type, brand: brand || null, kind, gov: govId, place: pi % PLACES[gi].length, x: best.x, z: best.z, h: best.h, w, d,
    fx, fz, road: best.road, displaced: best.displaced, entry: { x: best.x + fx * (d / 2 + 1), z: best.z + fz * (d / 2 + 1) }, name };
  placed.push(best.o);
  { const k = Math.floor(best.o.x / 150) * 100000 + Math.floor(best.o.z / 150); if (!PGRID.has(k)) PGRID.set(k, []); PGRID.get(k).push(best.o); }
  VENUES.push(v);
  return v;
}
// ---- local layouts -> solid colliders (oriented boxes) for the physics grid -----------------------
// local frame: x along the road, z towards the road (front edge at z = +d/2)
export function toWorld(v, lx, lz) { const c = Math.cos(v.h), s = Math.sin(v.h); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; }
const box = (v, lx, lz, w, d, extra = {}) => { const [x, z] = toWorld(v, lx, lz); return { x, z, hw: w / 2, hd: d / 2, ry: v.h, box: true, r: Math.hypot(w, d) / 2, ...extra }; };
const post = (v, lx, lz, r = 0.3) => { const [x, z] = toWorld(v, lx, lz); return { x, z, r }; };
// hollow building with a door gap in the front wall
export function shellSolids(v, bx, bz, bw, bd, door = 4) {
  const t = 0.4, out = [];
  out.push(box(v, bx, bz - bd / 2, bw, t), box(v, bx - bw / 2, bz, t, bd), box(v, bx + bw / 2, bz, t, bd));
  const side = (bw - door) / 2;
  out.push(box(v, bx - door / 2 - side / 2, bz + bd / 2, side, t), box(v, bx + door / 2 + side / 2, bz + bd / 2, side, t));
  return out;
}
// petrol station (local frame, 48 x 36 m; z = +18 is the road): canopy over two pump islands with two
// dispensers each, shop with cashier, automatic and manual car wash, oil-change bay, air, vacuum, totem
export const FUEL_LAYOUT = {
  canopy: { x: -4, z: 4.5, w: 18, d: 17, h: 5.4 },
  columns: [[-11, 9], [3, 9], [-11, 0], [3, 0]],
  islands: [{ x: -4, z: 9, len: 15 }, { x: -4, z: 0, len: 15 }],
  pumps: [{ n: 1, x: -8, z: 9 }, { n: 2, x: 0, z: 9 }, { n: 3, x: -8, z: 0 }, { n: 4, x: 0, z: 0 }],
  shop: { x: -15, z: -12, w: 12, d: 8, h: 4 },
  wash: { x: 12, z: -10, w: 6, d: 12, h: 4.2 },
  manual: { x: 19.5, z: -10, w: 6, d: 10, h: 3.8 },
  oil: { x: 2, z: -13, w: 7, d: 8, h: 4.2 },
  air: { x: 11, z: 5 }, vacuum: [[21, 1], [21, 5]], totem: { x: -22, z: 15.5 },
};
// barber shop: a small salon at the back of a paved forecourt
export const BARBER = { bw: 10, bd: 7, bh: 3.6, door: 2.2, bz: (v) => -v.d / 2 + 3.5 + 1 };
export const STORE_LAYOUT = {
  hyper: { bw: 64, bd: 40, bh: 8, park: 26 }, super: { bw: 38, bd: 24, bh: 6, park: 18 }, mini: { bw: 18, bd: 13, bh: 4.4, park: 12 },
};
export function storeBuilding(v) { const L = STORE_LAYOUT[v.kind]; return { ...L, bx: 0, bz: -v.d / 2 + L.bd / 2 + 1 }; }
export function venueSolids(v) {
  const S = [];
  if (v.type === 'store') {
    const b = storeBuilding(v);
    S.push(...shellSolids(v, b.bx, b.bz, b.bw, b.bd, v.kind === 'mini' ? 3 : 4.4));
    // interior: shelf rows and checkout counters (leave aisles for walking)
    storeInterior(v).forEach((it) => S.push(box(v, it.x, it.z, it.w, it.d)));
  } else if (v.type === 'fuel') {
    const F = FUEL_LAYOUT;
    F.columns.forEach(([x, z]) => S.push(post(v, x, z, 0.32)));
    F.islands.forEach((is) => S.push(box(v, is.x, is.z, is.len, 1.2)));
    S.push(...shellSolids(v, F.shop.x, F.shop.z, F.shop.w, F.shop.d, 2.4));
    S.push(box(v, F.shop.x + 2.6, F.shop.z - 1.0, 3.2, 0.9));                                   // cashier counter
    [F.wash, F.manual].forEach((b) => { S.push(box(v, b.x - b.w / 2, b.z, 0.3, b.d), box(v, b.x + b.w / 2, b.z, 0.3, b.d), box(v, b.x, b.z - b.d / 2, b.w, 0.3)); });
    S.push(box(v, F.oil.x - F.oil.w / 2, F.oil.z, 0.3, F.oil.d), box(v, F.oil.x + F.oil.w / 2, F.oil.z, 0.3, F.oil.d), box(v, F.oil.x, F.oil.z - F.oil.d / 2, F.oil.w, 0.3));
    S.push(post(v, F.air.x, F.air.z, 0.35), post(v, F.totem.x, F.totem.z, 0.4));
    F.vacuum.forEach(([x, z]) => S.push(post(v, x, z, 0.3)));
  } else if (v.type === 'barber') {
    const b = BARBER;
    S.push(...shellSolids(v, 0, b.bz(v), b.bw, b.bd, b.door));
    S.push(box(v, -2.2, b.bz(v) - 1.4, 1.0, 1.0), box(v, 1.2, b.bz(v) - 1.4, 1.0, 1.0));   // the two barber chairs
    S.push(post(v, b.door / 2 + 0.8, b.bz(v) + b.bd / 2 + 0.6, 0.15));                       // barber pole
  } else if (v.type === 'souk') {
    // two rows of shops along a covered lane; bollards keep cars out
    S.push(box(v, 0, -v.d / 2 + 2.2, v.w - 6, 0.5));
    [-1, 1].forEach((sd) => S.push(box(v, sd * (v.w / 4 + 1), v.d / 2 - 6.8, v.w / 2 - 5, 0.5)));   // front wall with a central gate
    for (let x = -v.w / 2 + 3; x <= v.w / 2 - 3; x += 1.6) { S.push(post(v, x, v.d / 2 - 1.2, 0.18)); }
    for (let k = -1; k <= 1; k += 2) for (let z = -v.d / 2 + 4; z < v.d / 2 - 2; z += 1.6) S.push(post(v, k * (v.w / 2 - 2), z, 0.18));
  } else if (v.type === 'louage' || v.type === 'bus') {
    const cols = v.type === 'louage' ? 5 : 4;
    if (v.type === 'louage') for (let i = 0; i < cols; i++) { const x = -v.w / 2 + 6 + i * ((v.w - 12) / (cols - 1)); S.push(post(v, x, -2, 0.4), post(v, x, -v.d / 2 + 8, 0.4)); }
    S.push(box(v, -v.w / 2 + 6, -v.d / 2 + 4, 8, 5));                                            // ticket office (guichet)
    if (v.type === 'bus') for (let i = 0; i < 3; i++) S.push(box(v, -12 + i * 14, -6, 10, 1.2)); // platforms
    if (v.type === 'louage') S.push(box(v, v.w / 2 - 6, -v.d / 2 + 4, 6, 3.5));                  // cafe kiosk
  } else {
    S.push(box(v, -v.w / 2 + 5, -v.d / 2 + 3, 7, 2.4));                                         // shelter
    S.push(post(v, v.w / 2 - 3, v.d / 2 - 2, 0.25));                                             // sign pole
  }
  return S;
}
export function storeInterior(v) {
  const b = storeBuilding(v), out = [];
  const rows = v.kind === 'hyper' ? 7 : v.kind === 'super' ? 4 : 2;
  const len = b.bw * (v.kind === 'mini' ? 0.55 : 0.62);
  for (let i = 0; i < rows; i++) out.push({ kind: 'shelf', x: -b.bw * 0.12, z: b.bz - b.bd / 2 + 4.5 + i * ((b.bd - 11) / Math.max(1, rows - 1)), w: len, d: 1.1, aisle: i });
  out.push({ kind: 'fridge', x: 0, z: b.bz - b.bd / 2 + 1.0, w: b.bw - 6, d: 1.0 });
  const tills = v.kind === 'hyper' ? 6 : v.kind === 'super' ? 3 : 1;
  for (let i = 0; i < tills; i++) out.push({ kind: 'till', x: b.bw / 2 - 5 - i * 3.6, z: b.bz + b.bd / 2 - 4.5, w: 1.0, d: 2.6, till: i });
  return out;
}
// ---- run the placement once every helper above exists
export const VENUE_FAILS = [];
PLAN.forEach(([g, t, pi, b]) => { // inside its governorate first; the compact governorates of Greater Tunis may spill just across a border
  const v = place(g, t, pi, b) || place(g, t, pi, b, 12) || place(g, t, pi, b, 12, 0.5, false) || place(g, t, pi, b, 12, 2.2, false); if (!v) VENUE_FAILS.push(`${g}:${t}:${b || pi}`); });

// clear the scenery on each footprint (whole structures go)
{
  const feet = VENUES.map((v) => ({ x: v.x, z: v.z, hw: v.w / 2 + 2, hd: v.d / 2 + 2, ry: v.h }));
  LANDMARKS.forEach((l) => {
    const mine = feet.filter((o) => Math.hypot(l.x - o.x, l.z - o.z) < 600);
    if (!mine.length) return;
    const hit = (e) => mine.some((o) => Math.abs(o.x - e.x) < 80 && Math.abs(o.z - e.z) < 80 && obbOverlap(o, e, 0));
    pruneGroups(l, (e, kind) => {
      if (kind === 'col') return e.r < 30 && hit({ x: e.x, z: e.z, hw: e.hw || e.r, hd: e.hd || e.r, ry: e.ry || 0 });
      if (kind === 'prim' && (e.g === 'peak' || e.g === 'disc' || Math.max(e.sx, e.sz) > 60)) return false;
      return hit(obbOf(e));
    }, 'venue');
  });
}

export const VENUE_SOLIDS = VENUES.flatMap(venueSolids);
export const VENUE_BY_ID = Object.fromEntries(VENUES.map((v) => [v.id, v]));
// is a point on a venue's lot? (used to keep trees, rocks and props off the lots)
const VGRID = new Map();
VENUES.forEach((v) => {
  const r = Math.hypot(v.w, v.d) / 2 + 4;
  for (let i = Math.floor((v.x - r) / 100); i <= Math.floor((v.x + r) / 100); i++) for (let j = Math.floor((v.z - r) / 100); j <= Math.floor((v.z + r) / 100); j++) {
    const k = i * 100000 + j; if (!VGRID.has(k)) VGRID.set(k, []); VGRID.get(k).push(v);
  }
});
export function venueAt(x, z, pad = 3) {
  const list = VGRID.get(Math.floor(x / 100) * 100000 + Math.floor(z / 100));
  if (!list) return null;
  for (const v of list) {
    const c = Math.cos(v.h), s = Math.sin(v.h), dx = x - v.x, dz = z - v.z;
    if (Math.abs(dx * c - dz * s) < v.w / 2 + pad && Math.abs(dx * s + dz * c) < v.d / 2 + pad) return v;
  }
  return null;
}
