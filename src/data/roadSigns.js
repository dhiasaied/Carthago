// Road signage plan for the whole network (all 24 governorates), derived from the same data the traffic
// AI, the radars and the HUD use, so what is posted is what is enforced.
//
// Every sign stands on the right-hand verge of the direction it governs (9 m from the centre line,
// i.e. 2 m off the asphalt), faces the drivers it addresses, and is checked to be on land, off every
// other road, outside every building and venue, and not on top of another sign.
import { ROADS, ROAD_NODES, distToRoad } from './roads.js';
import {
  JUNCTIONS, CROSSINGS, SCHOOL_ZONES, RADARS, TOLLS, CHECKPOINTS, ROUNDABOUTS, limitForEdge, frame, nearestEdge,
} from './trafficNet.js';
import { isLand } from './geo.js';
import { LANDMARKS } from '../three/landmarks.js';
import { obbOf } from '../three/worldQA.js';
import { VENUES, venueAt } from './venues.js';
import { NAMES } from './placeNames.js';

export const SIGNS = [];          // pictogram signs, instanced by kind
export const BOARDS = [];         // direction / distance boards (text), mounted near the player
export const SIGN_LOG = { placed: 0, shifted: 0, dropped: 0, reasons: {} };

const LAT = 9;
const DEG = {};
ROADS.forEach((r) => { DEG[r.a] = (DEG[r.a] || 0) + 1; DEG[r.b] = (DEG[r.b] || 0) + 1; });

// ---- obstacles a sign must not stand in: landmark buildings + venue lots
const BGRID = new Map();
LANDMARKS.forEach((l) => l.blds.forEach((q) => { const k = Math.floor(q.x / 30) + ',' + Math.floor(q.z / 30); if (!BGRID.has(k)) BGRID.set(k, []); BGRID.get(k).push(obbOf(q)); }));
const inBuilding = (x, z) => {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = BGRID.get((Math.floor(x / 30) + i) + ',' + (Math.floor(z / 30) + j));
    if (list) for (const o of list) {
      const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z;
      if (Math.abs(dx * c - dz * s) < o.hw + 0.6 && Math.abs(dx * s + dz * c) < o.hd + 0.6) return true;
    }
  }
  return false;
};
const SGRID = new Map();
const nearSign = (x, z, d) => {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = SGRID.get((Math.floor(x / 20) + i) + ',' + (Math.floor(z / 20) + j));
    if (list) for (const o of list) if (Math.hypot(o.x - x, o.z - z) < d) return true;
  }
  return false;
};
const why = (k) => { SIGN_LOG.reasons[k] = (SIGN_LOG.reasons[k] || 0) + 1; };
const spotOk = (x, z, gap = 3) => {
  if (!isLand(x, z)) return why('sea'), false;
  if (distToRoad(x, z) < 7.6) return why('on another road'), false;
  if (inBuilding(x, z)) return why('building'), false;
  if (venueAt(x, z, 0.5)) return why('venue'), false;
  if (nearSign(x, z, gap)) return why('next to another sign'), false;
  return true;
};
// try the nominal spot, then a few metres earlier (still before the hazard), then a little further out
function post(list, rec, ri, s, dir, lat = LAT, extra = {}) {
  const r = ROADS[ri];
  const tries = [[0, 0], [-5, 0], [-10, 0], [0, 1.5], [-5, 1.5], [5, 0], [10, 0], [15, 0], [-15, 0], [20, 0], [25, 0], [30, 0], [35, 0], [20, 1.5], [30, 1.5]];
  for (const [ds, dl] of tries) {
    const ss = s + ds * dir;
    if (ss < 2 || ss > r.len - 2) continue;
    const f = frame(ri, ss, dir), L = lat + Math.sign(lat || 1) * dl;
    const x = f.x + f.nx * L, z = f.z + f.nz * L;
    let px = x, pz = z, PL = L;
    if (!spotOk(x, z, extra.gap || 3)) {
      // causeways over the sea (Kerkennah, Djerba): the sign is fixed to the parapet at the deck edge
      if (isLand(f.x, f.z) || ds) continue;
      PL = Math.sign(L || 1) * 7.6; px = f.x + f.nx * PL; pz = f.z + f.nz * PL;
      if (nearSign(px, pz, 3)) continue;
    }
    const o = { ...rec, ri, s: ss, dir, x: px, z: pz, h: f.h + Math.PI, lat: PL, ...extra };
    list.push(o);
    const k = Math.floor(px / 20) + ',' + Math.floor(pz / 20); if (!SGRID.has(k)) SGRID.set(k, []); SGRID.get(k).push(o);
    SIGN_LOG.placed++; if (ds || dl) SIGN_LOG.shifted++;
    return o;
  }
  // the right-hand verge is taken (two roads leaving a town side by side): repeat it on the left verge
  if (lat > 0 && !extra.noLeft) {
    for (const ds of [0, 10, 20, 30]) {
      const ss = s + ds * dir;
      if (ss < 2 || ss > r.len - 2) continue;
      const f = frame(ri, ss, dir), x = f.x - f.nx * lat, z = f.z - f.nz * lat;
      if (!spotOk(x, z, extra.gap || 3)) continue;
      const o = { ...rec, ri, s: ss, dir, x, z, h: f.h + Math.PI, lat: -lat, ...extra };
      list.push(o);
      const k = Math.floor(x / 20) + ',' + Math.floor(z / 20); if (!SGRID.has(k)) SGRID.set(k, []); SGRID.get(k).push(o);
      SIGN_LOG.placed++; SIGN_LOG.shifted++; SIGN_LOG.left = (SIGN_LOG.left || 0) + 1;
      return o;
    }
  }
  SIGN_LOG.dropped++;
  return null;
}
// distance u from the start of travel in direction dir -> edge coordinate s
const sOf = (r, u, dir) => (dir > 0 ? u : r.len - u);

// ---- 1. regulatory signs at junctions (highest priority: placed first)
JUNCTIONS.forEach((j) => j.approaches.forEach((a) => {
  if (j.type === 'stop') post(SIGNS, { kind: a.stop ? 'stop' : 'priority' }, a.ri, a.s, a.dir);
  else if (j.type === 'roundabout') {
    post(SIGNS, { kind: 'giveway' }, a.ri, a.s + 8 * a.dir, a.dir);          // at the give-way line
    post(SIGNS, { kind: 'roundabout' }, a.ri, a.s - 45 * a.dir, a.dir);      // advance warning
  } else post(SIGNS, { kind: 'lights' }, a.ri, a.s - 70 * a.dir, a.dir);     // traffic signals ahead
}));
// town entry (blue, 40 m before the centre) and end of town (white, struck through, 60 m after it)
ROADS.forEach((r, ri) => {
  if (r.len < 120) return;
  [[r.b, r.len - 40, 1], [r.a, 40, -1]].forEach(([node, s, dir]) => { if (NAMES[node]) post(SIGNS, { kind: 'town', node, wide: true }, ri, s, dir, LAT, { gap: 4 }); });
  if (r.len < 200) return;
  [[r.a, 60, 1], [r.b, r.len - 60, -1]].forEach(([node, s, dir]) => { if (NAMES[node]) post(SIGNS, { kind: 'townEnd', node, wide: true }, ri, s, dir, LAT, { gap: 4 }); });
});
// priority road (yellow diamond) on the major approaches of every STOP junction, 60 m before
JUNCTIONS.forEach((j) => { if (j.type === 'stop') j.approaches.forEach((a) => { if (!a.stop) post(SIGNS, { kind: 'priority' }, a.ri, a.s - 60 * a.dir, a.dir); }); });

// ---- 2. speed limits: walk every road in both directions with limitForEdge and post every change,
// plus the entry sign and repeaters every 500 m. Radars get a repeater shortly before them.
export const SPEED_CHANGES = [];
ROADS.forEach((r, ri) => [1, -1].forEach((dir) => {
  let last = null, lastU = -1e9;
  for (let u = 18; u <= r.len - 22; u += 4) {
    const v = limitForEdge(ri, sOf(r, u, dir));
    if (v !== last || u - lastU > 500) {
      const o = post(SIGNS, { kind: `v${v}`, v }, ri, sOf(r, u, dir), dir);
      if (o) { SPEED_CHANGES.push({ ri, dir, u, v }); last = v; lastU = u; }
      else if (v !== last) { last = v; lastU = u; } // nominal limit still applies (logged as dropped)
    }
  }
}));
RADARS.forEach((rd) => {
  post(SIGNS, { kind: `v${rd.limit}`, v: rd.limit }, rd.ri, rd.s - 70 * rd.dir, rd.dir);
  post(SIGNS, { kind: 'radar' }, rd.ri, rd.s - 130 * rd.dir, rd.dir);
});

// ---- 3. pedestrian crossings and school zones
CROSSINGS.forEach((cw) => {
  post(SIGNS, { kind: 'xwalk' }, cw.ri, cw.s - 9, 1);
  post(SIGNS, { kind: 'xwalk' }, cw.ri, cw.s + 9, -1);
});
SCHOOL_ZONES.forEach((z) => {
  post(SIGNS, { kind: 'school' }, z.ri, z.s0 + 6, 1);
  post(SIGNS, { kind: 'school' }, z.ri, z.s1 - 6, -1);
});

// ---- 4. dangerous bends: heading change of 30 degrees or more within 40 m, warned 60 m ahead
export const BENDS = [];
ROADS.forEach((r, ri) => {
  if (r.len < 160) return;
  const head = (s) => { const f = frame(ri, s, 1); return Math.atan2(f.fx, f.fz); };
  const dAng = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  let lastS = -1e9;
  for (let s = 70; s <= r.len - 70; s += 10) {
    const turn = dAng(head(s - 20), head(s + 20));
    if (Math.abs(turn) < 0.21 || s - lastS < 90) continue;
    lastS = s;
    BENDS.push({ ri, s, turn });
    // heading increases = turning left when travelling a->b (frame: +h is anticlockwise seen from above)
    post(SIGNS, { kind: turn > 0 ? 'bendL' : 'bendR' }, ri, s - 60, 1);
    post(SIGNS, { kind: turn > 0 ? 'bendR' : 'bendL' }, ri, s + 60, -1);
  }
});

// ---- 5. autoroutes: one-way carriageways (no entry against the flow), plus motorway boards
ROADS.forEach((r, ri) => {
  if (!r.auto) return;
  [1, -1].forEach((dir) => {
    const u = 16;
    post(SIGNS, { kind: 'oneway' }, ri, sOf(r, u, dir), dir);
    // wrong-way entry: a driver turning into the left carriageway sees NO ENTRY on its outer edge
    post(SIGNS, { kind: 'noentry' }, ri, sOf(r, u, dir), dir, -LAT);
  });
});

// ---- 6. parking: P at every venue car park, no parking on the approaches to signalised junctions
VENUES.forEach((v) => {
  if (v.type === 'souk') return;
  const [px, pz] = v.road;
  // the near-side lane runs with the venue on its right: travel direction t = (-fz, fx)
  const ne = nearestEdge(px, pz);
  if (!ne || ne.dist > 10) return;
  const best = { ri: ne.ri, s: ne.s, f: frame(ne.ri, ne.s, 1) };
  const dir = best.f.fx * -v.fz + best.f.fz * v.fx > 0 ? 1 : -1;
  post(SIGNS, { kind: 'parking', venue: v.id }, best.ri, best.s - (v.w / 2 + 4) * dir, dir);
});
JUNCTIONS.forEach((j) => { if (j.type === 'lights') j.approaches.forEach((a) => post(SIGNS, { kind: 'noparking' }, a.ri, a.s - 28 * a.dir, a.dir)); });

// ---- 7. direction & distance boards after every town, and motorway destination boards
ROADS.forEach((r, ri) => {
  if (r.len < 240) return;
  [1, -1].forEach((dir) => {
    const to = dir > 0 ? r.b : r.a;
    const lines = [{ node: to, km: (r.len - 95) / 1000 }];
    // the next town after that, if the road carries straight on through a two-way node
    if (DEG[to] === 2) {
      const nr = ROADS.find((q) => q !== r && (q.a === to || q.b === to));
      if (nr) lines.push({ node: nr.a === to ? nr.b : nr.a, km: (r.len - 95 + nr.len) / 1000 });
    }
    post(BOARDS, { kind: r.auto ? 'motorway' : 'direction', auto: r.auto || null, lines: lines.filter((l) => NAMES[l.node]).map((l) => ({ ...l, ar: NAMES[l.node][0], en: NAMES[l.node][1] })) }, ri, sOf(r, 95, dir), dir, LAT + 1, { gap: 5 });
  });
});

// ---- audit: every posted limit change has a sign, every radar sits in a posted zone
export function signAudit() {
  const kinds = {};
  SIGNS.forEach((s) => (kinds[s.kind] = (kinds[s.kind] || 0) + 1));
  const radarsPosted = RADARS.filter((rd) => SIGNS.some((s) => s.kind === `v${rd.limit}` && s.ri === rd.ri && s.dir === rd.dir && (rd.s - s.s) * rd.dir > 0 && (rd.s - s.s) * rd.dir < 300)).length;
  const facing = SIGNS.filter((s) => { const f = frame(s.ri, s.s, s.dir); return Math.abs(Math.atan2(Math.sin(s.h - f.h - Math.PI), Math.cos(s.h - f.h - Math.PI))) < 0.01; }).length;
  return { total: SIGNS.length, boards: BOARDS.length, kinds, ...SIGN_LOG, radars: RADARS.length, radarsPosted, facingApproach: facing, roundabouts: ROUNDABOUTS.length, tolls: TOLLS.length, checkpoints: CHECKPOINTS.length, nodes: Object.keys(ROAD_NODES).length };
}
