// Static layout of the Tunisian road-control network, derived from the road graph:
// signalised junctions, stop/priority junctions, pedestrian crossings, speed zones, radars,
// autoroute medians, toll plazas, police checkpoints at governorate entrances and
// candidate sections for roadworks closures.
import { ROADS, ROAD_NODES, edgeKey } from './roads.js';
import { GOVERNORATES, GOV_BY_ID } from './governorates.js';
import { isLand, govIndexAt, PLACES } from './geo.js';
import { MONUMENT_SITES, walk } from './monumentSites.js';
import { ALL_MISSIONS } from './missions.js';
import { LANDMARKS, pruneGroups } from '../three/landmarks.js';

// ---- polyline helpers (edge-local coordinate s from node a to node b)
const CUM = ROADS.map((r) => { const c = [0]; for (let i = 1; i < r.pts.length; i++) c.push(c[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])); return c; });
export function onEdge(ri, s) {
  const r = ROADS[ri], c = CUM[ri];
  s = Math.max(0, Math.min(r.len, s));
  let i = 1;
  while (i < c.length - 1 && c[i] < s) i++;
  const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
  const L = c[i] - c[i - 1] || 1, t = (s - c[i - 1]) / L;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / L, dz: (bz - az) / L };
}
// point + direction for traffic travelling with sign dir (+1 a->b, -1 b->a); right-hand normal of travel
export function frame(ri, s, dir) {
  const p = onEdge(ri, s);
  const fx = p.dx * dir, fz = p.dz * dir;
  return { x: p.x, z: p.z, fx, fz, nx: -fz, nz: fx, h: Math.atan2(fx, fz) };
}

const DEG = {};
ROADS.forEach((r) => { DEG[r.a] = (DEG[r.a] || 0) + 1; DEG[r.b] = (DEG[r.b] || 0) + 1; });
const biomeAt = ([x, z]) => (isLand(x, z) ? GOVERNORATES[govIndexAt(x, z)].biome : 'coast');
const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11);

// ---- junctions: traffic lights in the north/coast and on autoroute interchanges, STOP + priority elsewhere
export const JUNCTIONS = [];
Object.entries(DEG).forEach(([node, deg]) => {
  if (deg < 3) return;
  const incident = ROADS.map((r, ri) => ({ r, ri })).filter(({ r }) => r.a === node || r.b === node);
  const rural = ['desert', 'steppe', 'oasis'].includes(biomeAt(ROAD_NODES[node]));
  const type = deg === 3 && rural && !incident.some(({ r }) => r.auto) ? 'stop' : 'lights';
  const approaches = incident.map(({ r, ri }) => {
    const dir = r.b === node ? 1 : -1;               // travelling towards the node
    const s = dir > 0 ? r.len - 24 : 24;              // stop line 24 m before the junction box
    const f = frame(ri, s, dir);
    return { ri, dir, s, len: r.len, ...f, ang: Math.atan2(f.fx, f.fz) };
  }).filter((a) => a.len > 70);
  approaches.sort((p, q) => p.ang - q.ang);
  approaches.forEach((a, i) => { a.group = i % 2; });
  if (type === 'stop') {
    // the two longest roads keep priority, the remaining approach must STOP
    const byLen = [...approaches].sort((p, q) => q.len - p.len);
    byLen.forEach((a, i) => { a.stop = i >= 2; });
  }
  JUNCTIONS.push({ node, type, approaches, offset: hash(node) % 36, x: ROAD_NODES[node][0], z: ROAD_NODES[node][1] });
});
// Tunisian towns are full of roundabouts (rond-points): about half of the urban signalised junctions away
// from the autoroutes become roundabouts. Traffic gives way to the ring, which circulates anticlockwise
// (island on the driver's left). The island is solid.
export const ROUNDABOUTS = [];
JUNCTIONS.forEach((j) => {
  if (j.type !== 'lights') return;
  const incident = ROADS.filter((r) => r.a === j.node || r.b === j.node);
  if (incident.some((r) => r.auto) || incident.length > 4 || hash(j.node + 'rb') % 2) return;
  j.type = 'roundabout';
  j.approaches.forEach((a) => { a.yield = true; });
  ROUNDABOUTS.push({ node: j.node, x: j.x, z: j.z, r: 2.4, ring: 6.2 });
});
export const CYCLE = 36; // s: group0 green 14 · amber 3 · all-red 1 · group1 green 14 · amber 3 · all-red 1
export function signal(j, group, t) {
  const c = (((t + j.offset) % CYCLE) + CYCLE) % CYCLE;
  const g0 = c < 14 ? 'green' : c < 17 ? 'amber' : 'red';
  const g1 = c >= 18 && c < 32 ? 'green' : c >= 32 && c < 35 ? 'amber' : 'red';
  return group === 0 ? g0 : g1;
}

// ---- toll plazas on the autoroutes; prices in dinars per vehicle category 1 / 2 / 3
const TOLL_DEF = [
  ['hammamlif|grombalia', 'Mornag Toll Plaza', 'محطة استخلاص مرناق', [2, 3, 6]],
  ['enfidha|hergla', 'Hergla Toll Plaza', 'محطة استخلاص هرقلة', [3, 5, 9]],
  ['sousse|eljem', 'Msaken Toll Plaza', 'محطة استخلاص مساكن', [2, 4, 7]],
  ['eljem|sfax', 'El Jem Toll Plaza', 'محطة استخلاص الجم', [3, 5, 9]],
  ['sfax|gabes', 'Sfax South Toll Plaza', 'محطة استخلاص صفاقس الجنوبية', [4, 6, 11]],
  ['ariana|mateur', 'Utique Toll Plaza', 'محطة استخلاص أوتيك', [2, 3, 6]],
  ['tebourba|medjez', 'Medjez el Bab Toll Plaza', 'محطة استخلاص مجاز الباب', [2, 4, 7]],
];
export const TOLLS = TOLL_DEF.map(([k, name, ar, price], i) => {
  const [a, b] = k.split('|');
  const ri = ROADS.findIndex((r) => r.key === edgeKey(a, b));
  const r = ROADS[ri];
  const s = r.len * 0.5;
  const f = frame(ri, s, 1);
  const lanes = [];
  // two booth lanes per direction: inner (3.3 m) on the carriageway, outer (9.4 m) on the plaza apron
  [1, -1].forEach((dir) => [3.3, 9.4].forEach((off, li) => {
    const fr = frame(ri, s, dir);
    lanes.push({ dir, li, off, gate: { x: fr.x + fr.nx * off + fr.fx * 3, z: fr.z + fr.nz * off + fr.fz * 3 }, stop: { x: fr.x + fr.nx * off - fr.fx * 1.5, z: fr.z + fr.nz * off - fr.fz * 1.5 }, h: fr.h, fx: fr.fx, fz: fr.fz, nx: fr.nx, nz: fr.nz, open: 0, openUntil: 0 });
  }));
  return { id: i, ri, s, name, ar, price, auto: r.auto, x: f.x, z: f.z, h: f.h, fx: f.fx, fz: f.fz, nx: f.nx, nz: f.nz, lanes };
});

// ---- police checkpoints at the 24 governorate entrances (inbound lane)
// the stopping lane needs ~100 m of free road before it, away from toll plazas and junctions
const tollGap = (x, z) => Math.min(...TOLLS.map((t) => Math.hypot(t.x - x, t.z - z)));
function clearOf(x, z, r) {
  return tollGap(x, z) > r + 110 && !JUNCTIONS.some((j) => Math.hypot(j.x - x, j.z - z) < r + 30);
}
export const CHECKPOINTS = MONUMENT_SITES.map((site) => {
  const e = site.entry;
  let q = null;
  let best = null, bestGap = -Infinity;
  // inbound past the entry first, then outbound before it (still facing inbound traffic)
  const rev = e ? [...e.pts].reverse() : null;
  const cands = [];
  for (let d = 30; d <= 600; d += 15) cands.push(e ? walk(e.pts, e.i, e.x, e.z, d) : { x: site.road.x, z: site.road.z, dx: 1, dz: 0 });
  if (e) for (let d = 30; d <= 600; d += 15) { const w = walk(rev, rev.length - 2 - e.i, e.x, e.z, d); cands.push({ x: w.x, z: w.z, dx: -w.dx, dz: -w.dz }); }
  for (const w of cands) {
    if (q) break;
    if (clearOf(w.x, w.z, 30)) q = w;
    else {
      const jg = Math.min(...JUNCTIONS.map((j) => Math.hypot(j.x - w.x, j.z - w.z)));
      const score = Math.min(tollGap(w.x, w.z) - 140, (jg - 60) * 3);
      if (score > bestGap) { bestGap = score; best = w; }
    }
  }
  if (!q) q = best || { x: site.road.x, z: site.road.z, dx: 1, dz: 0 };
  const fx = q.dx, fz = q.dz;
  return { gov: site.gov, name: GOV_BY_ID[site.gov].en, ar: GOV_BY_ID[site.gov].ar, x: q.x, z: q.z, fx, fz, nx: -fz, nz: fx, h: Math.atan2(fx, fz), barrier: 0, closed: false, openUntil: 0 };
});

// ---- pedestrian crossings with signals in towns (degree-2 nodes = town centres along a road)
export const CROSSINGS = [];
Object.entries(DEG).forEach(([node, deg]) => {
  if (deg !== 2) return;
  const ri = ROADS.findIndex((r) => (r.a === node || r.b === node) && r.len > 140);
  if (ri < 0) return;
  const r = ROADS[ri];
  const s = r.a === node ? 34 : r.len - 34;
  const f = frame(ri, s, 1);
  if (!clearOf(f.x, f.z, 20) || CHECKPOINTS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < 70)) return;
  CROSSINGS.push({ node, ri, s, ...f, offset: hash(node) % 30 });
});
// school zones: some town crossings are outside a school; 30 km/h for 70 m either side
export const SCHOOL_ZONES = CROSSINGS.filter((cw) => hash(cw.node + 'school') % 3 === 0).map((cw) => ({ ri: cw.ri, s: cw.s, s0: cw.s - 70, s1: cw.s + 70, node: cw.node }));
export const XCYCLE = 30; // cars green 20 · amber 3 · red 7 (pedestrians cross)
export function crossingSignal(cw, t) {
  const c = (((t + cw.offset) % XCYCLE) + XCYCLE) % XCYCLE;
  return c < 20 ? 'green' : c < 23 ? 'amber' : 'red';
}

// ---- speed limits: autoroute 110, urban 50, national roads 90; toll plazas 30
// Every limit returned here is posted on a sign (see roadSigns.js, which walks this same function), so
// the AI, the radars and the HUD always agree with what the driver can read.
const SCHOOL_BY_EDGE = {};
export function limitForEdge(ri, s) {
  const r = ROADS[ri];
  if (TOLLS.some((t) => t.ri === ri && Math.abs(t.s - s) < 90)) return 30;
  if (r.auto) return 110;
  for (const z of SCHOOL_BY_EDGE[ri] || []) if (s >= z.s0 && s <= z.s1) return 30;
  return s < 160 || r.len - s < 160 ? 50 : 90;
}
SCHOOL_ZONES.forEach((z) => (SCHOOL_BY_EDGE[z.ri] ||= []).push(z));
export const LIMIT_CLASSES = [30, 50, 90, 110];
// nearest edge lookup (coarse grid of road vertices)
const VG = new Map();
ROADS.forEach((r, ri) => { for (let s = 0; s <= r.len; s += 12) { const p = onEdge(ri, s); const k = Math.floor(p.x / 60) + ',' + Math.floor(p.z / 60); if (!VG.has(k)) VG.set(k, []); VG.get(k).push({ ri, s, x: p.x, z: p.z }); } });
export function nearestEdge(x, z) {
  const i = Math.floor(x / 60), j = Math.floor(z / 60);
  let best = null, bd = Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const v of VG.get(i + a + ',' + (j + b)) || []) {
    const d = Math.hypot(v.x - x, v.z - z);
    if (d < bd) { bd = d; best = v; }
  }
  return best ? { ...best, dist: bd } : null;
}

// ---- speed cameras (radars): in all 24 governorates, urban (50), open road (90) and autoroute (110).
// A radar is only placed where the same limit has been in force for at least 150 m before it (so a
// sign has been passed) and well clear of junctions, crossings, tolls and checkpoints.
export const RADARS = [];
{
  const build = (T) => {
    const cands = [];
    ROADS.forEach((r, ri) => {
      if (r.len < 160) return;
      for (let s = 60; s <= r.len - 60; s += 20) for (const dir of [1, -1]) {
        const lim = limitForEdge(ri, s);
        let steady = true;
        for (let k = 10; k <= T.steady; k += 10) { const sb = s - dir * k; if (sb < 0 || sb > r.len || limitForEdge(ri, sb) !== lim) { steady = false; break; } }
        if (!steady || lim === 30) continue;
        const f = frame(ri, s, dir);
        const px = f.x + f.nx * 9.2, pz = f.z + f.nz * 9.2;
        if (!isLand(px, pz) || !isLand(f.x, f.z)) continue;
        if (JUNCTIONS.some((j) => Math.hypot(j.x - f.x, j.z - f.z) < T.j) || CROSSINGS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < T.x)
          || TOLLS.some((t) => Math.hypot(t.x - f.x, t.z - f.z) < T.t) || CHECKPOINTS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < T.c)) continue;
        cands.push({ ri, s, dir, limit: lim, gi: govIndexAt(f.x, f.z), ...f });
      }
    });
    return cands;
  };
  const strict = build({ steady: 150, j: 90, x: 60, t: 220, c: 160 });
  const relaxed = build({ steady: 100, j: 50, x: 40, t: 150, c: 90 });
  const add = (g, c) => RADARS.push({ id: `R${RADARS.length + 1}`, gov: g.id, ri: c.ri, s: c.s, dir: c.dir, limit: c.limit, x: c.x, z: c.z, fx: c.fx, fz: c.fz, nx: c.nx, nz: c.nz, h: c.h });
  const free = (c, chosen, gap) => chosen.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > gap) && RADARS.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 120 || o.ri !== c.ri || o.dir !== c.dir);
  GOVERNORATES.forEach((g, gi) => {
    const chosen = [];
    for (const list of [strict, relaxed]) {
      const mine = list.filter((c) => c.gi === gi);
      for (const lim of [50, 110, 90]) {
        if (chosen.some((c) => c.limit === lim)) continue;
        const pool = mine.filter((c) => c.limit === lim && free(c, chosen, 200));
        if (pool.length) chosen.push(pool[hash(g.id + lim) % pool.length]);
      }
      if (chosen.length) break;
    }
    if (!chosen.length) {
      // tiny governorates without a usable stretch of their own: the nearest one to their towns, assigned to them
      const pts = PLACES[gi];
      const near = relaxed.map((c) => ({ c, d: Math.min(...pts.map((p) => Math.hypot(c.x - p.x, c.z - p.z))) })).filter(({ c }) => free(c, chosen, 200)).sort((a, b) => a.d - b.d);
      if (near.length) chosen.push(near[0].c);
    }
    chosen.slice(0, 3).forEach((c) => add(g, c));
  });
}

// ---- speed-limit & autoroute signs
export const SPEED_SIGNS = [];
ROADS.forEach((r, ri) => {
  if (r.len < 380) return;
  if (r.auto) {
    [[60, 1], [r.len - 60, -1]].forEach(([s, dir]) => SPEED_SIGNS.push({ v: 110, auto: r.auto, ...frame(ri, s, dir) }));
  } else {
    // 50 when entering each town, 90 when leaving it
    [[r.len - 165, 1, 50], [165, -1, 50], [175, 1, 90], [r.len - 175, -1, 90]].forEach(([s, dir, v]) => SPEED_SIGNS.push({ v, ...frame(ri, s, dir) }));
  }
});

// ---- public transport: one bus line per governorate (capital and up to four neighbouring towns, on
// ordinary roads), with a roadside stop 70 m after each town in both directions
export const BUS_ROUTES = [];
export const BUS_STOPS = [];
{
  const nodesOf = Object.keys(ROAD_NODES);
  const adj = {};
  ROADS.forEach((r, ri) => { if (r.auto) return; (adj[r.a] ||= []).push({ ri, to: r.b }); (adj[r.b] ||= []).push({ ri, to: r.a }); });
  const usedEdge = new Set();
  GOVERNORATES.forEach((g, gi) => {
    const cap = PLACES[gi][0];
    let start = null, bd = Infinity;
    nodesOf.forEach((k) => { if (!adj[k]) return; const [x, z] = ROAD_NODES[k]; const d = Math.hypot(x - cap.x, z - cap.z); if (d < bd) { bd = d; start = k; } });
    if (!start) return;
    const nodes = [start], legs = [];
    for (let k = 0; k < 4; k++) {
      const cur = nodes[nodes.length - 1];
      const opts = (adj[cur] || []).filter((e) => !nodes.includes(e.to) && ROADS[e.ri].len > 150).sort((a, b) => (usedEdge.has(a.ri) - usedEdge.has(b.ri)) || (ROADS[a.ri].len - ROADS[b.ri].len));
      if (!opts.length) break;
      const e = opts[0];
      legs.push({ ri: e.ri, dir: ROADS[e.ri].a === cur ? 1 : -1 });
      nodes.push(e.to); usedEdge.add(e.ri);
    }
    if (!legs.length) return;
    const line = 10 + gi * 3;
    BUS_ROUTES.push({ id: BUS_ROUTES.length, gov: g.id, line, nodes, legs });
  });
  // stops: on every route leg, both ways, 70 m after leaving a town, on the right-hand shoulder
  const seen = new Set();
  BUS_ROUTES.forEach((rt) => rt.legs.forEach((lg) => [lg.dir, -lg.dir].forEach((dir) => {
    const key = `${lg.ri}:${dir}`, r = ROADS[lg.ri];
    if (seen.has(key) || r.len < 220) return;
    const s = dir > 0 ? 70 : r.len - 70;
    const f = frame(lg.ri, s, dir);
    const x = f.x + f.nx * 9.5, z = f.z + f.nz * 9.5;
    if (!isLand(x, z) || CROSSINGS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < 30) || JUNCTIONS.some((j) => Math.hypot(j.x - f.x, j.z - f.z) < 45)
      || RADARS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < 40) || CHECKPOINTS.some((c) => Math.hypot(c.x - f.x, c.z - f.z) < 120)) return;
    seen.add(key);
    BUS_STOPS.push({ id: `B${BUS_STOPS.length}`, route: rt.id, line: rt.line, ri: lg.ri, s, dir, x, z, h: f.h, fx: f.fx, fz: f.fz, nx: f.nx, nz: f.nz,
      town: dir > 0 ? r.a : r.b, toward: dir > 0 ? r.b : r.a });
  })));
}

// ---- autoroute median guardrail (separates the carriageways: wrong-way U-turns are impossible)
export const MEDIAN = [];
ROADS.forEach((r, ri) => {
  if (!r.auto) return;
  for (let s = 45; s <= r.len - 45; s += 6) {
    if (TOLLS.some((t) => t.ri === ri && Math.abs(t.s - s) < 26)) continue;
    const p = onEdge(ri, s);
    MEDIAN.push({ x: p.x, z: p.z, h: Math.atan2(p.dx, p.dz), ri, s });
  }
});

// ---- roadworks: candidate sections on national roads (never a bridge of the network, never on a mission route)
const missionPts = ALL_MISSIONS.flatMap((m) => [...m.checkpoints, ...(m.items || []), m.start]);
function connectedWithout(key) {
  const adj = {};
  ROADS.forEach((r) => { if (r.key === key) return; (adj[r.a] ||= []).push(r.b); (adj[r.b] ||= []).push(r.a); });
  const start = ROADS[0].a, seen = new Set([start]), st = [start];
  while (st.length) { const u = st.pop(); for (const v of adj[u] || []) if (!seen.has(v)) { seen.add(v); st.push(v); } }
  return seen.size === Object.keys(ROAD_NODES).length;
}
export const CLOSURE_SITES = [];
ROADS.forEach((r, ri) => {
  if (r.auto || r.len < 320) return;
  const s0 = r.len * 0.36, s1 = r.len * 0.64;
  for (let s = s0 - 60; s <= s1 + 60; s += 15) {
    const p = onEdge(ri, s);
    if (missionPts.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 55)) return;
    if (CHECKPOINTS.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 80) || CROSSINGS.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 60) || RADARS.some((c) => c.ri === ri && Math.abs(c.s - s) < 10)) return;
  }
  if (!connectedWithout(r.key)) return;
  CLOSURE_SITES.push({ ri, key: r.key, a: r.a, b: r.b, s0, s1 });
});

// ---- road infrastructure has priority over scenery: clear the toll plazas and checkpoint areas
{
  const zones = [
    ...TOLLS.map((t) => ({ x: t.x, z: t.z, fx: t.fx, fz: t.fz, along: 48, lat: 22 })),
    ...CHECKPOINTS.map((c) => ({ x: c.x - c.fx * 35, z: c.z - c.fz * 35, fx: c.fx, fz: c.fz, along: 50, lat: 18 })),
  ];
  const inZone = (e, pad) => zones.some((zn) => {
    const dx = e.x - zn.x, dz = e.z - zn.z;
    return Math.abs(dx * zn.fx + dz * zn.fz) < zn.along + pad && Math.abs(dx * -zn.fz + dz * zn.fx) < zn.lat + pad;
  });
  LANDMARKS.forEach((l) => {
    if (!zones.some((zn) => Math.hypot(zn.x - l.x, zn.z - l.z) < 400)) return;
    pruneGroups(l, (e, kind) => kind === 'bld' ? inZone(e, Math.max(e.w, e.d) / 2)
      : kind === 'prim' ? e.g !== 'peak' && e.g !== 'disc' && Math.max(e.sx, e.sz) < 40 && inZone(e, Math.max(e.sx, e.sz) / 2)
      : kind === 'sign' ? inZone(e, 1) : e.r < 20 && inZone(e, e.r), 'toll/checkpoint');
  });
}

// ---- solid road furniture for the physics grid: toll islands + booths, checkpoint shelter and patrol car
export const INFRA_SOLIDS = [];
TOLLS.forEach((t) => {
  const ax = Math.cos(t.h), az = -Math.sin(t.h);           // local x axis of the plaza (across the road)
  [0, -6.3, 6.3, -12.6, 12.6].forEach((lx) => {
    INFRA_SOLIDS.push({ x: t.x + ax * lx, z: t.z + az * lx, hw: 0.8, hd: 8, ry: t.h, box: true, r: 8.1 });
  });
});
ROUNDABOUTS.forEach((rb) => INFRA_SOLIDS.push({ x: rb.x, z: rb.z, r: rb.r }));
BUS_STOPS.forEach((b) => INFRA_SOLIDS.push({ x: b.x + b.nx * 1.2, z: b.z + b.nz * 1.2, hw: 0.8, hd: 2.3, ry: b.h, box: true, r: 2.5 }));   // shelter: long side along the road
CHECKPOINTS.forEach((c) => {
  const L = (lat, along) => [c.x + c.nx * lat + c.fx * along, c.z + c.nz * lat + c.fz * along];
  const [sx, sz] = L(12, -6); INFRA_SOLIDS.push({ x: sx, z: sz, hw: 1.3, hd: 1.3, ry: c.h, box: true, r: 1.9 });
  const [px, pz] = L(11.5, 5); INFRA_SOLIDS.push({ x: px, z: pz, hw: 0.95, hd: 2.35, ry: c.h, box: true, r: 2.6 });
});
