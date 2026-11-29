// Living streets: AI traffic on the national roads, pedestrians around plazas, bilingual road signs.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { isLand, govIndexAt } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { FleetBatch, MODELS, PLATE_CELLS } from './fleet.js';
import { ROADS, ROAD_NODES, distToRoad, closedEdges } from '../data/roads.js';
import { walker, subject } from '../game/onfoot.js';
import { ride } from '../game/rides.js';
import { PeopleBatch, pickArch, archFromSeed } from './people.js';
import { collidersNear } from '../game/world.js';
import { inWater } from './landmarks.js';
import { venueAt } from '../data/venues.js';
import { JUNCTIONS, ROUNDABOUTS, BUS_ROUTES, BUS_STOPS, frame, signal, CROSSINGS, crossingSignal, TOLLS, CHECKPOINTS, CLOSURE_SITES, nearestEdge, onEdge, limitForEdge } from '../data/trafficNet.js';
import { tc } from '../game/trafficControl.js';
import { LANDMARKS } from './landmarks.js';
import { vehicle } from '../game/vehicleState.js';
import { traffic, peds } from '../game/traffic.js';
import { em, reportNpcCrash } from '../game/emergency.js';
import { atlasMaterial } from './facades.js';
import { useGame } from '../store/useGame.js';
import { NAMES } from '../data/placeNames.js';
import { SIGNS } from '../data/roadSigns.js';

// ---------------------------------------------------------------- road polylines
const PATHS = ROADS.map((r) => {
  const cum = [0];
  for (let i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
  return { ...r, cum, len: cum[cum.length - 1] };
});
// A junction manoeuvre (and the exclusive junction box) starts this far from the node: 12 m, or further
// out where two roads leave the same town almost side by side (until they are 15 m apart), so cars on
// those two roads never share asphalt outside a reserved box.
const TDE = {};
PATHS.forEach((pa, i) => [pa.a, pa.b].forEach((node) => {
  const at = (P, u) => sample(P, P.a === node ? u : P.len - u, {});
  let td = 12;
  for (let u = 12; u <= 45; u += 3) {
    const me = at(pa, u);
    const close = PATHS.some((pb, j) => j !== i && (pb.a === node || pb.b === node) && u < pb.len && (() => { const o = at(pb, u); return Math.hypot(o.x - me.x, o.z - me.z) < 15; })());
    if (!close) break;
    td = u + 3;
  }
  TDE[`${pa.key}|${node}`] = Math.min(td, pa.len * 0.45);
}));
const TD = (p, node) => TDE[`${p.key}|${node}`] ?? Math.min(12, p.len * 0.35);
// every control point on every road, in edge coordinates, for the direction of travel it governs
const CONTROLS = ROADS.map(() => []);
JUNCTIONS.forEach((j) => j.approaches.forEach((a) => {
  if (j.type === 'roundabout' || (j.type === 'stop' && !a.stop)) return;
  // the AI stop line never lies inside the junction box (long boxes where two roads leave side by side)
  const P = PATHS[a.ri], td = TD(P, j.node) + 2;
  const sc = a.dir > 0 ? Math.min(a.s, P.len - td) : Math.max(a.s, td);
  CONTROLS[a.ri].push({ s: sc, dir: a.dir, kind: j.type === 'stop' ? 'stop' : 'light', j, a, id: `${j.node}:${a.ri}` });
}));
CROSSINGS.forEach((cw) => {
  CONTROLS[cw.ri].push({ s: cw.s - 7, dir: 1, kind: 'xwalk', cw, id: `x${cw.node}+` });
  CONTROLS[cw.ri].push({ s: cw.s + 7, dir: -1, kind: 'xwalk', cw, id: `x${cw.node}-` });
});
TOLLS.forEach((t) => [1, -1].forEach((dir) => CONTROLS[t.ri].push({ s: t.s - 1.5 * dir, dir, kind: 'toll', lane: t.lanes.find((L) => L.dir === dir && L.li === 0), id: `t${t.id}${dir}` })));
CHECKPOINTS.forEach((cp) => {
  const ne = nearestEdge(cp.x, cp.z);
  if (!ne) return;
  const p = onEdge(ne.ri, ne.s);
  const dir = p.dx * cp.fx + p.dz * cp.fz > 0 ? 1 : -1;
  CONTROLS[ne.ri].push({ s: ne.s - 3 * dir, dir, kind: 'cp', cp, id: `c${cp.gov}` });
});
CLOSURE_SITES.forEach((c, i) => {
  CONTROLS[c.ri].push({ s: c.s0 - 6, dir: 1, kind: 'closure', ci: i, id: `w${i}+` });
  CONTROLS[c.ri].push({ s: c.s1 + 6, dir: -1, kind: 'closure', ci: i, id: `w${i}-` });
});

const BY_NODE = {};
PATHS.forEach((p, i) => { (BY_NODE[p.a] ||= []).push(i); (BY_NODE[p.b] ||= []).push(i); });

function sample(p, s, out) {
  s = Math.max(0, Math.min(p.len - 0.001, s));
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < s) i++;
  const t = (s - p.cum[i - 1]) / (p.cum[i] - p.cum[i - 1] || 1);
  const a = p.pts[i - 1], b = p.pts[i];
  out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t;
  out.dx = b[0] - a[0]; out.dz = b[1] - a[1];
  const L = Math.hypot(out.dx, out.dz) || 1; out.dx /= L; out.dz /= L;
  return out;
}

// what you meet on a Tunisian road (weights): saloons and small cars, yellow taxis, white louages,
// shared taxis, pickups, vans, trucks, buses, and the locally built Wallyscar range
const MIX = [['sedan', 17], ['hatch', 15], ['suv', 8], ['offroad', 4], ['pickup', 7], ['taxi', 12], ['collectif', 5], ['louage', 10],
  ['bus', 3], ['coach', 2], ['delivery', 5], ['truck', 4], ['scooter', 6], ['motorbike', 3], ['wallys_iris', 3], ['wallys_216', 3], ['wallys_izis', 1.5], ['wallys_wolf', 1], ['wallys_annibal', 1.5]];
// regional character: the south (desert, oasis, steppe) has more pickups, 4x4s, louages and lorries and fewer
// taxis and scooters; the coast and the north have more taxis and two-wheelers (Sfax and its mopeds)
const REGION = {
  desert: { pickup: 2.2, offroad: 2.5, louage: 1.4, truck: 1.5, taxi: 0.5, scooter: 0.6, hatch: 0.7, coach: 1.3, wallys_annibal: 2 },
  oasis: { pickup: 2, offroad: 1.8, louage: 1.3, taxi: 0.6, scooter: 1.2, motorbike: 1.4 },
  steppe: { pickup: 1.8, truck: 1.4, louage: 1.3, taxi: 0.7, offroad: 1.4 },
  coast: { taxi: 1.4, scooter: 1.8, hatch: 1.2, collectif: 1.3 },
  north: { taxi: 1.3, scooter: 1.2, hatch: 1.2, suv: 1.2 },
};
function pickModel(biome) {
  const mul = REGION[biome] || {};
  const w = MIX.map(([k, v]) => [k, v * (mul[k] ?? 1)]);
  let r = Math.random() * w.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of w) { if ((r -= v) < 0) return k; }
  return 'sedan';
}

const N_CARS = 34;

// ---------------------------------------------------------------- driving model
// Intelligent Driver Model: smooth acceleration, a safe time gap to whatever is ahead in the lane,
// comfortable braking, emergency braking only when something appears suddenly.
const IDM = { T: 1.5, s0: 3.5, b: 2.4, bMax: 7.5 };
const idm = (v, v0, a, gap, dv) => {
  const free = 1 - Math.pow(v / Math.max(0.5, v0), 4);
  if (gap === Infinity) return a * free;
  const sStar = IDM.s0 + Math.max(0, v * IDM.T + (v * dv) / (2 * Math.sqrt(a * IDM.b)));
  return a * (free - (sStar / Math.max(0.2, gap)) ** 2);
};
const JNODE = {}; JUNCTIONS.forEach((j) => (JNODE[j.node] = j));
const RB = {}; ROUNDABOUTS.forEach((r) => (RB[r.node] = r));
const LANE = 3.3;
const lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);
export const trafficStats = { t: 0, samples: 0, minGap: Infinity, overlaps: 0, wrongLane: 0, redRuns: 0, boxConflicts: 0, uturns: 0, maxSpeedOver: 0, waits: 0 };

// the path through a junction (or round a roundabout, or a U-turn at a closure when node is null)
function turnPath(c, p, node, nri) {
  const np = PATHS[nri];
  const uturn = node == null;
  const ndir = uturn || nri === c.ri ? -c.dir : np.a === node ? 1 : -1;
  const sIn = c.s;                                         // from wherever the car is now
  const q0 = sample(p, sIn, {}), f0 = [q0.dx * c.dir, q0.dz * c.dir];
  const P0 = [q0.x - f0[1] * c.lane, q0.z + f0[0] * c.lane];
  const sOut = uturn ? c.s : ndir > 0 ? TD(np, node) : np.len - TD(np, node);
  const q2 = sample(np, sOut, {}), f2 = [q2.dx * ndir, q2.dz * ndir];
  const P2 = [q2.x - f2[1] * LANE, q2.z + f2[0] * LANE];
  const Nn = uturn ? [q0.x + f0[0] * 6, q0.z + f0[1] * 6] : ROAD_NODES[node];
  const pts = [];
  const rb = !uturn && RB[node];
  if (rb) {
    // round the island anticlockwise (it stays on the driver's left), entering and leaving on a spiral
    const a0 = Math.atan2(P0[1] - Nn[1], P0[0] - Nn[0]), a1 = Math.atan2(P2[1] - Nn[1], P2[0] - Nn[0]);
    let d = a0 - a1; while (d <= 0.35) d += Math.PI * 2; while (d > Math.PI * 2 + 0.35) d -= Math.PI * 2;
    const r0 = Math.hypot(P0[0] - Nn[0], P0[1] - Nn[1]), r1 = Math.hypot(P2[0] - Nn[0], P2[1] - Nn[1]);
    const n = Math.max(14, Math.ceil(d * 9));
    for (let k = 0; k <= n; k++) {
      const t = k / n, th = a0 - d * t;
      const r = t < 0.22 ? lerp(r0, rb.ring, smooth(t / 0.22)) : t > 0.78 ? lerp(rb.ring, r1, smooth((t - 0.78) / 0.22)) : rb.ring;
      pts.push([Nn[0] + Math.cos(th) * r, Nn[1] + Math.sin(th) * r]);
    }
  } else {
    // quadratic curve through the point where the two lane lines meet (or ahead of the end for a U-turn)
    const den = f0[0] * f2[1] - f0[1] * f2[0];
    let C = [(P0[0] + P2[0]) / 2, (P0[1] + P2[1]) / 2];
    if (Math.abs(den) > 0.15) {
      const t = ((P2[0] - P0[0]) * f2[1] - (P2[1] - P0[1]) * f2[0]) / den;
      if (t > 0 && t < 40) C = [P0[0] + f0[0] * t, P0[1] + f0[1] * t];
    } else if (f0[0] * f2[0] + f0[1] * f2[1] < 0) C = [Nn[0] + f0[0] * 4, Nn[1] + f0[1] * 4];
    for (let k = 0; k <= 12; k++) { const t = k / 12, u = 1 - t; pts.push([u * u * P0[0] + 2 * u * t * C[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * C[1] + t * t * P2[1]]); }
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const ang = Math.abs(Math.atan2(f0[0] * f2[1] - f0[1] * f2[0], f0[0] * f2[0] + f0[1] * f2[1]));
  const vmax = Math.min(rb ? 6 : ang > 1.2 ? 6 : ang > 0.5 ? 9 : ang > 0.25 ? 12 : 99, (Math.min(limitForEdge(nri, sOut), uturn ? 30 : 999) / 3.6) * 0.96);
  const cr = f0[0] * f2[1] - f0[1] * f2[0];
  const side = rb ? -1 : cr < -0.25 ? 1 : cr > 0.25 ? -1 : 0;
  return { pts, cum, len: cum[cum.length - 1], u: 0, nri, ndir, sOut, vmax, node, uturn, side: uturn ? 1 : side };
}
function onTurn(T, u, out) {
  let i = 1; while (i < T.cum.length - 1 && T.cum[i] < u) i++;
  const a = T.pts[i - 1], b = T.pts[i], L = T.cum[i] - T.cum[i - 1] || 1, t = Math.min(1, Math.max(0, (u - T.cum[i - 1]) / L));
  out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.h = Math.atan2(b[0] - a[0], b[1] - a[1]);
  return out;
}

// bus lines: every leg of every route, for placing buses; stops per road, for halting
const ROUTE_LEGS = BUS_ROUTES.flatMap((rt) => rt.legs.map((lg, k) => ({ rt, k, ri: lg.ri })));
const STOPS_BY_EDGE = {}; BUS_STOPS.forEach((b) => (STOPS_BY_EDGE[b.ri] ||= []).push(b));
const SHOULDER = 6.0;   // a halted vehicle sits here: followers pass it in their own lane, no overtaking
function spawn(c, cars, forceModel) {
  // pick a road near the player, away from junction manoeuvres and with room in the lane
  const nearGov = GOVERNORATES[govIndexAt(vehicle.x, vehicle.z)];
  const model = forceModel || pickModel(nearGov?.biome);
  const onLine = model === 'bus' && ROUTE_LEGS.length;
  for (let tries = 0; tries < 40; tries++) {
    const leg = onLine ? ROUTE_LEGS[Math.floor(Math.random() * ROUTE_LEGS.length)] : null;
    const ri = leg ? leg.ri : Math.floor(Math.random() * PATHS.length);
    const p = PATHS[ri];
    if (closedEdges.has(p.key) || p.len < 70) continue;
    const tdA = TD(p, p.a), tdB = TD(p, p.b);
    if (p.len - tdA - tdB < 50) continue;
    const s = tdA + 20 + Math.random() * (p.len - tdA - tdB - 40);
    const q = sample(p, s, {});
    const d = Math.hypot(q.x - vehicle.x, q.z - vehicle.z);
    if (d < 120 || d > 650) continue;
    const fwd = Math.random() < 0.5 ? 1 : -1;
    const dir = leg ? fwd * leg.rt.legs[leg.k].dir : Math.random() < 0.5 ? 1 : -1;
    if (cars.some((o) => o !== c && o.active && o.ri === ri && o.dir === dir && !o.turn && Math.abs(o.s - s) < 40)) continue;
    c.ri = ri; c.s = s; c.dir = dir; c.turn = null; c.next = null; c.plan = null; c.boxNode = null; c.boxFrom = null; c.waitNode = null;
    c.model = model;
    c.route = leg ? leg.rt : null; c.legIdx = leg ? leg.k : 0; c.fwd = fwd; c.nextLeg = null;
    c.halt = null; c.door = 0; c.stopDone = null; c.hasFare = Math.random() < 0.5; c.pickT = 15 + Math.random() * 50;
    const M = MODELS[c.model];
    c.heavy = M.kind === 'bus' || M.kind === 'truck';
    c.base = c.heavy ? 14 + Math.random() * 2.5 : M.kind === 'moto' ? (c.model === 'scooter' ? 11 + Math.random() * 4 : 15 + Math.random() * 8) : 14 + Math.random() * 12;
    if (c.model === 'coach') c.base = 18 + Math.random() * 4;
    c.accel = c.heavy ? 0.9 : 1.3 + Math.random() * 0.5;
    // start at a speed that already respects the limits coming up (no spawning at 110 just before a toll)
    let vs = Math.min(c.base, (limitForEdge(ri, s) / 3.6) * 0.9) * 0.8;
    for (let k = 10; k <= 300; k += 10) { const ss = s + dir * k; if (ss < 0 || ss > p.len) break; const lm = (limitForEdge(ri, ss) / 3.6) * 0.9; vs = Math.min(vs, Math.sqrt(lm * lm + 2 * 1.4 * Math.max(0, k - 30))); }
    c.speed = vs;
    c.checkMe = Math.random() < 0.3; c.passed = null; c.wait = 0;
    c.color = M.colors[Math.floor(Math.random() * M.colors.length)];
    c.plate = Math.floor(Math.random() * PLATE_CELLS); c.len = M.L; c.r = Math.min(2.6, Math.max(2.0, M.W * 1.15));
    c.lane = LANE; c.distracted = 0; c.red = null;
    c.active = true;
    return;
  }
  if (onLine) return spawn(c, cars, 'delivery');   // no bus line near the player right now
  c.active = false;
}
// the next road at a junction: a bus follows its line and turns round at the termini; others pick one
function chooseNext(c, node) {
  if (c.route) {
    const rt = c.route;
    let k = c.legIdx + c.fwd, fwd = c.fwd;
    if (k < 0 || k >= rt.legs.length) { fwd = -fwd; k = c.legIdx; }
    const nri = rt.legs[k].ri;
    if (!closedEdges.has(PATHS[nri].key)) { c.nextLeg = { k, fwd }; return nri; }
    c.route = null;                                   // line diverted by roadworks: drive on as ordinary traffic
  }
  const opts = (BY_NODE[node] || []).filter((k) => k !== c.ri && !closedEdges.has(PATHS[k].key));
  return opts.length ? opts[Math.floor(Math.random() * opts.length)] : c.ri;
}
const isRb = (node) => !!RB[node];
// may this car enter the junction box now? Nobody from another approach inside, the player not in it,
// and no car from another approach has been waiting longer.
function boxFree(c, node, cars) {
  const from = `${c.ri}:${c.dir}`;
  for (const o of cars) if (o !== c && o.active && o.boxNode === node && o.boxFrom !== from) return false;
  const N = ROAD_NODES[node];
  if (Math.hypot(vehicle.x - N[0], vehicle.z - N[1]) < 15) return false;
  for (const o of cars) if (o !== c && o.active && o.waitNode === node && `${o.ri}:${o.dir}` !== from && o.waitSince < (c.waitSince ?? Infinity)) return false;
  return true;
}

// passengers walking between the kerb and a halted taxi or bus (visual only)
const PAX = [];
const PAX_COLS = ['#2b3a55', '#7a2f2f', '#f4f1e8', '#3b5a3a', '#c9a46a', '#1c1c1c', '#5a4a7a'];
function addPassengers(c, H) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;
  const doors = c.model === 'bus' ? [4.6, 0.4] : [-0.75];
  const n = c.model === 'bus' ? 2 + Math.floor(Math.random() * 3) : 1;
  for (let k = 0; k < n; k++) {
    const along = doors[k % doors.length] + (Math.random() - 0.5) * 0.6;
    const dx = c.x + fx * along + rx * 1.6, dz = c.z + fz * along + rz * 1.6;            // at the door, on the kerb side
    const kx = c.x + fx * (along + (Math.random() - 0.5) * 4) + rx * 4.2, kz = c.z + fz * (along + (Math.random() - 0.5) * 4) + rz * 4.2;  // on the kerb
    const boarding = c.model === 'bus' ? k % 2 === 0 : H.board;
    PAX.push({ arch: archFromSeed(c.x * 3 + k, GOVERNORATES[govIndexAt(c.x, c.z)]?.biome), seed: Math.random() * 1000, x0: boarding ? kx : dx, z0: boarding ? kz : dz, x1: boarding ? dx : kx, z1: boarding ? dz : kz, t: -k * 0.8, dur: 2.2 + Math.random() * 0.8, color: PAX_COLS[Math.abs(k + Math.floor(c.x * 7)) % PAX_COLS.length] });
  }
}
function Passengers() {
  const batch = useMemo(() => new PeopleBatch(40), []);
  const list = useMemo(() => [], []);
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    for (let i = PAX.length - 1; i >= 0; i--) { PAX[i].t += dt; if (PAX[i].t > PAX[i].dur) PAX.splice(i, 1); }
    list.length = 0;
    for (const q of PAX) {
      if (q.t < 0) continue;
      const u = q.t / q.dur;
      list.push({ x: q.x0 + (q.x1 - q.x0) * u, z: q.z0 + (q.z1 - q.z0) * u, h: Math.atan2(q.x1 - q.x0, q.z1 - q.z0), arch: q.arch, seed: q.seed, mode: 'walk' });
    }
    batch.update(list, clock.elapsedTime);
  });
  return <primitive object={batch.group} />;
}

function Traffic() {
  const cars = useMemo(() => Array.from({ length: N_CARS }, () => ({ x: 0, z: 0, h: 0, active: false })), []);
  const fleet = useMemo(() => new FleetBatch(N_CARS), []);
  const items = useMemo(() => [], []);
  const q = useMemo(() => ({}), []);
  const t = useRef(0);
  useMemo(() => { if (import.meta.env.DEV) { window.__trafficStats = trafficStats; window.__cars = cars; } }, []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (!(dt > 0)) return;
    t.current += dt;
    trafficStats.t += dt;
    traffic.length = 0;
    // the accident system occasionally needs a rear-end shunt (only if accidents are enabled in Settings)
    if (em.time > em.npcCooldownUntil && useGame.getState().settings.accidents && Math.random() < dt / 240) {
      const pair = [];
      for (const a of cars) for (const b of cars) {
        if (a === b || !a.active || !b.active || a.ri !== b.ri || a.dir !== b.dir || a.turn || b.turn) continue;
        const ah = (b.x - a.x) * Math.sin(a.h) + (b.z - a.z) * Math.cos(a.h);
        if (ah > 8 && ah < 45 && Math.hypot(a.x - vehicle.x, a.z - vehicle.z) < 320) pair.push(a);
      }
      if (pair.length) pair[0].distracted = 9;
    }
    const pv = (vehicle.kmh || 0) / 3.6, ph = vehicle.heading ?? 0;
    let n = 0;
    cars.forEach((c, i) => {
      if (!c.active || (i % 4 === Math.floor(t.current * 2) % 4 && Math.hypot(c.x - vehicle.x, c.z - vehicle.z) > 750)) spawn(c, cars);
      if (!c.active) return;
      const p = PATHS[c.ri];
      const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;
      const rem = c.turn ? Infinity : c.dir > 0 ? p.len - c.s : c.s;
      const node = c.dir > 0 ? p.b : p.a;

      // ---- desired speed: the posted limit here and the limits coming up (slow down before the sign)
      let v0 = c.base;
      if (c.turn) v0 = Math.min(v0, c.turn.vmax);
      else {
        v0 = Math.min(v0, (limitForEdge(c.ri, c.s) / 3.6) * 0.96);
        for (let k = 10; k <= 320; k += k < 80 ? 10 : 20) {
          const ss = c.s + c.dir * k; if (ss < 0 || ss > p.len) break;
          const lim = (limitForEdge(c.ri, ss) / 3.6) * 0.96;
          v0 = Math.min(v0, Math.sqrt(lim * lim + 2 * 1.6 * Math.max(0, k - 25)));
        }
      }
      // choose the next road well before the junction, so the turn speed is known in advance
      if (!c.turn && c.next == null && rem < 70) {
        c.next = chooseNext(c, node);
        c.plan = turnPath(c, p, node, c.next);
      }
      if (!c.turn && c.plan && rem < 60) v0 = Math.min(v0, Math.sqrt(c.plan.vmax ** 2 + 2 * 1.6 * Math.max(0, rem - TD(p, node))));
      // the limit at the start of the next road (towns begin with 50, autoroutes stay at 110)
      if (!c.turn && rem < 320) {
        const nexts = c.next != null ? [c.next] : (BY_NODE[node] || []).filter((k) => k !== c.ri);
        const lim = nexts.length ? Math.min(...nexts.map((k) => { const np = PATHS[k]; return limitForEdge(k, np.a === node ? 5 : np.len - 5); })) : 50;
        const vn = (lim / 3.6) * 0.96;
        v0 = Math.min(v0, Math.sqrt(vn * vn + 2 * 1.6 * Math.max(0, rem - 4)));
      }

      // ---- what is ahead in my lane: cars (on any road), the player's car, the player on foot
      let acc = idm(c.speed, v0, c.accel, Infinity, 0), gapMin = Infinity;
      c.why = 'free';
      const lead = (gap, vl, why) => { gapMin = Math.min(gapMin, gap); const a2 = idm(c.speed, v0, c.accel, gap, c.speed - vl); if (a2 < acc) { acc = a2; c.why = why; } };
      if (c.distracted <= 0) {
        for (const o of cars) {
          if (o === c || !o.active) continue;
          const dx = o.x - c.x, dz = o.z - c.z;
          const ah = dx * fx + dz * fz;
          if (ah <= 0 || ah > 70) continue;
          const lat = Math.abs(dx * rx + dz * rz), cosd = Math.cos(o.h - c.h);
          if (lat > 2.4 || cosd < -0.3) continue;                      // another lane, or oncoming
          // inside a junction: follow only traffic going my way, never the cars queuing outside my box
          if (c.turn && (cosd < 0.5 || (!o.turn && o.waitNode === c.turn.node))) continue;
          lead(ah - (c.len + o.len) / 2, Math.max(0, o.speed * cosd), 'car:' + cars.indexOf(o));
        }
      } else {
        c.distracted -= dt;
        for (const o of cars) {
          if (o === c || !o.active || o.ri !== c.ri || o.dir !== c.dir) continue;
          if (Math.hypot(o.x - c.x, o.z - c.z) < 4.2) { c.distracted = 0; reportNpcCrash(c, o); break; }
        }
        if (!c.active) return;
      }
      {
        const dx = vehicle.x - c.x, dz = vehicle.z - c.z, ah = dx * fx + dz * fz;
        if (ah > 0 && ah < 70 && Math.abs(dx * rx + dz * rz) < 2.6) lead(ah - (c.len + 4.5) / 2, Math.max(0, pv * Math.cos(ph - c.h)), 'player');
        if (walker.active && !walker.hidden) {
          const wx = walker.x - c.x, wz = walker.z - c.z, wa = wx * fx + wz * fz;
          if (wa > 0 && wa < 40 && Math.abs(wx * rx + wz * rz) < 2.2) lead(wa - c.len / 2 - 1, 0, 'walker');
        }
      }

      // ---- accident scenes and emergency vehicles
      let laneT = LANE;
      for (const hz of em.hazards) {
        const ah = (hz.x - c.x) * fx + (hz.z - c.z) * fz;
        const lat = Math.abs((hz.x - c.x) * rx + (hz.z - c.z) * rz);
        if (ah < -14 || ah > 80 || lat > 16) continue;
        v0 = Math.min(v0, ah < 24 ? 3.5 : 8);
        const held = hz.control && ah > 24 && ah < 44 && Math.floor(em.time / 9) % 2 === (c.dir > 0 ? 0 : 1);
        // only pull out round the scene when the opposite lane is clear: never into oncoming traffic
        const clear = !cars.some((o) => {
          if (!o.active || o === c || Math.cos(o.h - c.h) > -0.5) return false;
          const a2 = (o.x - c.x) * fx + (o.z - c.z) * fz;
          return a2 > -10 && a2 < ah + 70 && Math.abs((o.x - c.x) * rx + (o.z - c.z) * rz) < 10;
        });
        if (held || (!clear && ah > 12)) lead(ah - 14, 0, 'hazard');
        else laneT = -1.2;
      }
      for (const u of em.units) {
        if (u.state === 'done') continue;
        const ah = (u.x - c.x) * fx + (u.z - c.z) * fz, lat = Math.abs((u.x - c.x) * rx + (u.z - c.z) * rz);
        if (u.siren && ah < 0 && ah > -45 && lat < 5) { v0 = Math.min(v0, 6); laneT = 5.6; }   // pull over for the siren
        if (ah > 0 && ah < 30 && lat < 3.4) lead(ah - 4, 0, 'unit');
      }

      // ---- halts: a bus at its stop, a taxi picking up or dropping off. Pull onto the shoulder, stop,
      // open the doors while passengers walk to or from the kerb, then rejoin only when nothing is close behind.
      if (!c.turn && !c.halt) {
        if (c.model === 'bus') {
          for (const b of STOPS_BY_EDGE[c.ri] || []) {
            const d = (b.s - c.s) * c.dir;
            if (b.dir === c.dir && d > 25 && d < 110 && c.stopDone !== b.id) { c.halt = { s: b.s, id: b.id, kind: 'bus', t: 0, need: 7 + Math.random() * 4, phase: 'in' }; break; }
          }
        } else if (c.model === 'taxi' && (c.pickT -= dt) < 0) {
          // looking for a fare: keep checking until the taxi is somewhere a pickup is allowed
          const sT = c.s + c.dir * 45, remT = c.dir > 0 ? p.len - sT : sT;
          const clearOfControls = !CONTROLS[c.ri].some((k) => k.dir === c.dir && Math.abs(k.s - sT) < 60) && !(STOPS_BY_EDGE[c.ri] || []).some((b) => Math.abs(b.s - sT) < 40);
          if (remT > TD(p, node) + 50 && (c.dir > 0 ? sT : p.len - sT) > 40 && limitForEdge(c.ri, sT) <= 50 && clearOfControls) { c.halt = { s: sT, id: `t${i}:${Math.round(sT)}`, kind: 'taxi', t: 0, need: 4.5, phase: 'in', board: !c.hasFare }; c.pickT = 30 + Math.random() * 50; }
        }
      }
      let doorT = 0;
      if (c.halt && !c.turn) {
        const H = c.halt, d = (H.s - c.s) * c.dir;
        if (H.phase === 'in') {
          if (d < 75) laneT = SHOULDER;
          v0 = Math.min(v0, Math.sqrt(4 + 2 * 1.4 * Math.max(0, d)));
          lead(d - 0.4 + IDM.s0, 0, 'halt');
          if (d < 1.8 && c.speed < 0.3 && Math.abs(c.lane - SHOULDER) < 0.35) { H.phase = 'dwell'; H.t = 0; addPassengers(c, H); }
        } else if (H.phase === 'dwell') {
          laneT = SHOULDER; lead(0.2, 0, 'halt'); doorT = 1; H.t += dt;
          if (H.t > H.need) { H.phase = 'out'; if (H.kind === 'taxi') c.hasFare = !c.hasFare; }
        } else {
          laneT = SHOULDER;
          const behind = cars.some((o) => o !== c && o.active && (o.turn ? Math.hypot(o.x - c.x, o.z - c.z) < 40 : o.ri === c.ri && o.dir === c.dir && (c.s - o.s) * c.dir > -6 && (c.s - o.s) * c.dir < 60));
          const pdx = vehicle.x - c.x, pdz = vehicle.z - c.z, pBehind = pdx * fx + pdz * fz < 0 && pdx * fx + pdz * fz > -60 && Math.abs(pdx * rx + pdz * rz + c.lane - LANE) < 2.5;
          if (c.door > 0.05 || behind || pBehind) lead(0.2, 0, 'merge');
          else { c.stopDone = H.id; c.halt = null; laneT = LANE; }
        }
      }
      c.door += (doorT - c.door) * Math.min(1, dt * 2.5);

      // ---- road rules: signals, STOP, tolls, checkpoints, closures (a stopped "leader" at the line)
      c.mustStop = false;
      if (!c.turn) {
        let next = null, rk = Infinity;
        for (const k of CONTROLS[c.ri]) {
          if (k.dir !== c.dir) continue;
          const d = (k.s - c.s) * c.dir;
          if (d > -0.5 && d < rk) { rk = d; next = k; }
        }
        c.pending = !!(next && c.passed !== next.id && rk < rem + 0.5 && next.kind !== 'closure');
        if (next && rk < 110 && c.passed !== next.id) {
          let stop = false;
          if (next.kind === 'light' || next.kind === 'xwalk') {
            const sg = next.kind === 'light' ? signal(next.j, next.a.group, tc.t) : crossingSignal(next.cw, tc.t);
            // amber: carry on only if the line is crossed before amber ends at the current speed; otherwise stop
            let amberLeft = 0;
            if (sg === 'amber') {
              if (next.kind === 'light') { const cy = (((tc.t + next.j.offset) % 36) + 36) % 36; amberLeft = next.a.group === 0 ? 17 - cy : 35 - cy; }
              else { const cy = (((tc.t + next.cw.offset) % 30) + 30) % 30; amberLeft = 23 - cy; }
            }
            // decided once, when amber first shows: go only with a second to spare, otherwise stop
            if (sg === 'amber' && c.amberFor !== next.id) { c.amberFor = next.id; c.amberGo = c.speed > 2 && rk / c.speed < amberLeft - 1.0; }
            if (sg === 'green') c.amberFor = null;
            const makesIt = sg === 'amber' && c.amberFor === next.id && c.amberGo;
            if (makesIt) v0 = Math.max(v0, Math.min(c.speed, (Math.min(limitForEdge(c.ri, c.s), limitForEdge(c.ri, next.s)) / 3.6) * 0.96));   // keep moving through
            stop = sg === 'red' ? !(c.amberGo && c.amberFor === next.id && rk < 2) : (sg === 'amber' && !makesIt);
            c.ctlGap = rk - 1.2;
            if (sg === 'red' && rk < 0.3 && c.speed > 3 && c.red !== next.id) { trafficStats.redRuns++; c.red = next.id; trafficStats.lastRed = [PATHS[c.ri].key, Math.round(c.speed * 3.6), next.kind]; }
            if (rk < 0.4 && !stop) c.passed = next.id;
          } else if (next.kind === 'stop' || next.kind === 'toll' || (next.kind === 'cp' && (next.cp.closed || c.checkMe))) {
            stop = true;
            if (rk < 3.2 && c.speed < 0.9) {
              c.wait += dt;
              const need = next.kind === 'stop' ? 1.6 : next.kind === 'toll' ? 2.6 : 3.4;
              if (c.wait > need) {
                c.passed = next.id; c.wait = 0; stop = false;
                if (next.kind === 'toll') { next.lane.openUntil = tc.t + 3.2; next.lane.openBy = 'npc'; }
                if (next.kind === 'cp') next.cp.openUntil = tc.t + 3.2;
              }
            }
          } else if (next.kind === 'cp') {
            v0 = Math.min(v0, 7);                                               // officers wave traffic through slowly
          } else if (next.kind === 'closure' && tc.closures.includes(next.ci)) {
            stop = true;
            if (rk < 30 && c.speed < 1.5) {
              // turn back at the barrier, only into a clear opposite lane, and follow the detour
              const clear = !cars.some((o) => o.active && o !== c && o.ri === c.ri && o.dir !== c.dir && Math.abs(o.s - c.s) < 60);
              if (clear) { c.turn = turnPath(c, p, null, c.ri); c.passed = null; c.next = null; c.plan = null; trafficStats.uturns++; }
            }
          }
          if (stop && !c.turn) lead(rk - 1.2 + IDM.s0, 0, 'ctl:' + next.kind);   // standstill ~1.2 m before the line
          if (stop && (next.kind === 'light' || next.kind === 'xwalk') && rk < 25) c.mustStop = true; else c.mustStop = false;
        }
        // ---- junction box: one approach at a time, first come first served; the ring has priority
        if (!c.turn && JNODE[node] && rem < TD(p, node) + 24) {
          // a car joins the first-come queue only once nothing else (a red light, a STOP) holds it
          if (c.pending) c.waitNode = null;
          else if (rem < TD(p, node) + 12 && !c.waitNode) { c.waitNode = node; c.waitSince = trafficStats.t; }
          if (isRb(node)) v0 = Math.min(v0, Math.sqrt(30 + 2 * 1.6 * Math.max(0, rem - TD(p, node))));
          // queue 6 m short of the box: exit curves of shallow-angle roads can sweep the box edge
          if (!boxFree(c, node, cars)) { lead(Math.max(0.3, rem - TD(p, node) - 6) - 0.5 + IDM.s0, 0, 'box:' + node); trafficStats.waits += dt; }
        }
      }

      // ---- integrate speed (comfortable limits, emergency braking only when needed)
      // above the desired speed (a lower limit ahead, a turn): slow down firmly, not with the weak free-road term
      if (c.speed > v0) acc = Math.min(acc, -Math.min(4.5, (c.speed - v0) * 2.2));
      acc = Math.max(-IDM.bMax, Math.min(c.accel, acc));
      if (c.mustStop && !c.turn) { const need = (c.speed * c.speed) / (2 * Math.max(0.5, c.ctlGap || 1)); if (need > -acc) acc = -Math.min(9, need); }
      c.speed = Math.max(0, c.speed + acc * dt);
      if (gapMin < 0.5) c.speed = Math.min(c.speed, 0.5);
      c.lane += Math.max(-1.2 * dt, Math.min(1.2 * dt, laneT - c.lane));      // gentle, slow lateral moves only

      // ---- move along the road or through the junction manoeuvre
      if (c.turn) {
        c.turn.u += c.speed * dt;
        onTurn(c.turn, Math.min(c.turn.u, c.turn.len), q);
        c.x = q.x; c.z = q.z; c.h = q.h;
        if (c.turn.u >= c.turn.len) {
          const T = c.turn;
          c.ri = T.nri; c.dir = T.ndir; c.s = T.sOut; c.lane = LANE;
          c.turn = null; c.next = null; c.plan = null; c.boxNode = null; c.boxFrom = null; c.passed = null;
          if (c.nextLeg) { c.legIdx = c.nextLeg.k; c.fwd = c.nextLeg.fwd; c.nextLeg = null; }
        }
      } else {
        c.s += c.speed * dt * c.dir;
        const rem2 = c.dir > 0 ? p.len - c.s : c.s;
        if (rem2 <= TD(p, node) && !c.pending) {
          const jn = JNODE[node];
          if (jn && !boxFree(c, node, cars)) { c.speed = 0; }
          else {
            if (c.next == null) c.next = chooseNext(c, node);
            c.turn = turnPath(c, p, node, c.next);
            c.turn.u = 0;
            if (jn) { c.boxNode = node; c.boxFrom = `${c.ri}:${c.dir}`; }
            c.waitNode = null;
          }
        }
        if (!c.turn) {
          sample(p, c.s, q);
          const ffx = q.dx * c.dir, ffz = q.dz * c.dir;
          c.x = q.x - ffz * c.lane; c.z = q.z + ffx * c.lane;
          c.h = Math.atan2(ffx, ffz);
          c.hzT = laneT === LANE ? (c.hzT || 0) + dt : 0;
          if (c.lane < 1.2 && laneT === LANE && c.hzT > 8) trafficStats.wrongLane++;
          if (laneT === SHOULDER) trafficStats.halts = (trafficStats.halts || 0) + dt;
        } else { onTurn(c.turn, 0, q); c.x = q.x; c.z = q.z; c.h = q.h; }
      }
      if (!c.turn) { const lim = limitForEdge(c.ri, c.s); if (c.speed * 3.6 - lim > trafficStats.maxSpeedOver) { trafficStats.maxSpeedOver = c.speed * 3.6 - lim; trafficStats.overAt = [PATHS[c.ri].key, c.dir, Math.round(c.s), Math.round(PATHS[c.ri].len), lim, Math.round(c.speed * 3.6), c.why, c.model]; } }
      traffic.push(c);
      const hfx = Math.sin(c.h), hfz = Math.cos(c.h);
      if (c.len > 6) for (const o of [-0.32, 0.32]) traffic.push({ x: c.x + hfx * c.len * o, z: c.z + hfz * c.len * o, r: 1.5, fixed: true, sub: true, owner: c });
      c.spin = (c.spin || 0) + (c.speed * dt) / 0.36;
      // brake lights when slowing or held; indicators before a turn, when pulling over (right) or rejoining (left)
      c.pitch = (c.pitch || 0) + ((Math.max(-0.035, Math.min(0.02, -acc * 0.006))) - (c.pitch || 0)) * Math.min(1, dt * 6);
      const plan = c.turn || (c.plan && rem < 45 ? c.plan : null);
      const blink = c.halt ? (c.halt.phase === 'out' ? 1 : -1) : plan ? plan.side : 0;
      items[n] = { model: c.model, x: c.x, z: c.z, h: c.h, color: c.color, plate: c.plate, spin: c.spin, doors: c.door, brake: acc < -0.8 || c.speed < 0.3, blink, pitch: c.pitch, y: 0 };
      n++;
    });
    // ---- safety monitor (dev QA): spacing between cars, overlaps, junction-box exclusivity
    trafficStats.samples++;
    for (let a = 0; a < cars.length; a++) {
      const A = cars[a]; if (!A.active) continue;
      for (let b = a + 1; b < cars.length; b++) {
        const Bc = cars[b]; if (!Bc.active) continue;
        const d = Math.hypot(A.x - Bc.x, A.z - Bc.z);
        if (d > 40) continue;
        const same = Math.cos(A.h - Bc.h) > 0.3, sideBySide = Math.abs((Bc.x - A.x) * Math.cos(A.h) - (Bc.z - A.z) * Math.sin(A.h)) > 2.4;
        if (same && !sideBySide) { const gap = d - (A.len + Bc.len) / 2; if (gap < trafficStats.minGap) trafficStats.minGap = gap; }
        if (d < Math.min(A.len, Bc.len) * 0.5 && !(A.distracted > 0 || Bc.distracted > 0)) { trafficStats.overlaps++; trafficStats.lastOverlap = [a, b, A.why, Bc.why, !!A.turn, !!Bc.turn, A.ri, A.dir, Bc.ri, Bc.dir, Math.round(A.s), Math.round(Bc.s), +d.toFixed(1), A.boxFrom, Bc.boxFrom]; }
        if (A.boxNode && A.boxNode === Bc.boxNode && A.boxFrom !== Bc.boxFrom) trafficStats.boxConflicts++;
      }
    }
    items.length = n;
    const tod = useGame.getState().settings.timeOfDay;
    fleet.update(items, { night: tod === 'night' || tod === 'dawn' });
  });
  return <primitive object={fleet.group} />;
}

// ---------------------------------------------------------------- pedestrians
// Every town near the player gets strollers round its square, people chatting in small groups, and
// walkers on the pavements along its roads (each pavement run checked clear of buildings, walls, venue
// lots, water and other roads); bus stops get people waiting. Characters are Tunisian archetypes.
const MAX_PEDS = 260;
const blockedAt = (x, z, pad = 0.6) => {
  if (!isLand(x, z) || inWater(x, z, 0.5) || distToRoad(x, z) < 8.4 || venueAt(x, z, 0.5)) return true;
  for (const c of collidersNear(x, z)) {
    if (c.box) { const cs = Math.cos(c.ry), sn = Math.sin(c.ry), dx = x - c.x, dz = z - c.z; if (Math.abs(dx * cs - dz * sn) < c.hw + pad && Math.abs(dx * sn + dz * cs) < c.hd + pad) return true; }
    else if (Math.hypot(c.x - x, c.z - z) < (c.r || 0.5) + pad) return true;
  }
  return false;
};
const TOWN = new Map();
function townPlan(l) {
  if (TOWN.has(l.id)) return TOWN.get(l.id);
  const gov = GOVERNORATES[govIndexAt(l.x, l.z)], biome = gov?.biome;
  const place = l.type === 'medina' || l.type === 'walledMedina' || l.type === 'kasbah' ? 'medina' : l.type === 'beach' ? 'beach' : 'city';
  let seed = Math.abs(Math.floor(l.x * 13 + l.z * 7)) + 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const plan = { strollers: [], groups: [], walkers: [] };
  for (let k = 0; k < 10; k++) {
    const R = 13 + rnd() * 11, w = (0.04 + rnd() * 0.06) * (rnd() < 0.5 ? 1 : -1), a0 = rnd() * 6.283;
    if (blockedAt(l.x + Math.cos(a0) * R, l.z + Math.sin(a0) * R, 0.3)) continue;
    plan.strollers.push({ R, w, a0, arch: pickArch(rnd(), biome, place), seed: rnd() * 1000 });
  }
  for (let g = 0; g < 2; g++) {
    const a = rnd() * 6.283, R = 10 + rnd() * 8, cx = l.x + Math.cos(a) * R, cz = l.z + Math.sin(a) * R;
    if (blockedAt(cx, cz, 1.2)) continue;
    const n = 2 + Math.floor(rnd() * 2);
    for (let k = 0; k < n; k++) { const b = (k / n) * 6.283; plan.groups.push({ x: cx + Math.cos(b) * 0.75, z: cz + Math.sin(b) * 0.75, h: Math.atan2(-Math.cos(b), -Math.sin(b)), arch: pickArch(rnd(), biome, place), seed: rnd() * 1000 }); }
  }
  // pavement runs on the roads leaving the town's nearest node
  let node = null, bd = Infinity;
  Object.entries(ROAD_NODES).forEach(([k, [x, z]]) => { const dd = Math.hypot(x - l.x, z - l.z); if (dd < bd) { bd = dd; node = k; } });
  if (node && bd < 160) ROADS.forEach((r, ri) => {
    if (r.a !== node && r.b !== node) return;
    [1, -1].forEach((side) => {
      let run = [];
      const flush = () => { if (run.length >= 5) plan.walkers.push({ path: run, arch: pickArch(rnd(), biome, place), seed: rnd() * 1000, u: rnd(), dir: rnd() < 0.5 ? 1 : -1, speed: 1.0 + rnd() * 0.5 }, ...(run.length > 12 ? [{ path: run, arch: pickArch(rnd(), biome, place), seed: rnd() * 1000, u: rnd(), dir: -1, speed: 0.9 + rnd() * 0.5 }] : [])); run = []; };
      for (let u = 24; u <= Math.min(r.len - 24, 180); u += 3) {
        const s = r.a === node ? u : r.len - u, f = frame(ri, s, 1);
        const x = f.x + f.nx * 9.8 * side, z = f.z + f.nz * 9.8 * side;
        if (blockedAt(x, z)) flush(); else run.push([x, z]);
      }
      flush();
    });
  });
  plan.walkers = plan.walkers.slice(0, 12);
  TOWN.set(l.id, plan);
  if (TOWN.size > 60) TOWN.delete(TOWN.keys().next().value);
  return plan;
}
const STOP_WAIT = BUS_STOPS.map((b, i) => [0, 1].map((k) => ({ x: b.x + b.nx * (1.0 + k * 0.4) + b.fx * (k ? 1.3 : -0.9), z: b.z + b.nz * (1.0 + k * 0.4) + b.fz * (k ? 1.3 : -0.9), h: Math.atan2(-b.nx, -b.nz), arch: (i * 5 + k * 3) % 19, seed: i * 31 + k, mode: 'wait' })));
function Pedestrians() {
  const batch = useMemo(() => new PeopleBatch(MAX_PEDS), []);
  const near = useRef({ towns: [], stops: [] });
  const tick = useRef(-9);
  const list = useMemo(() => [], []);
  useFrame(({ clock }, rawDt) => {
    const T = clock.elapsedTime, dt = Math.min(rawDt, 0.05);
    if (T - tick.current > 1) {
      tick.current = T;
      const p = ride.active ? ride : subject();
      near.current.towns = LANDMARKS.filter((l) => l.blds.length > 8 && Math.abs(l.x - p.x) < 420 && Math.abs(l.z - p.z) < 420 && Math.hypot(l.x - p.x, l.z - p.z) < 420).map((l) => [l, townPlan(l)]);
      near.current.stops = BUS_STOPS.map((b, i) => [b, i]).filter(([b]) => Math.hypot(b.x - p.x, b.z - p.z) < 260).map(([, i]) => STOP_WAIT[i]);
    }
    list.length = 0; peds.length = 0;
    const carNear = (x, z) => (vehicle.kmh || 0) > 4 && Math.hypot(vehicle.x - x, vehicle.z - z) < 4;
    for (const [l, plan] of near.current.towns) {
      for (const s of plan.strollers) {
        const a = s.a0 + T * s.w, x = l.x + Math.cos(a) * s.R, z = l.z + Math.sin(a) * s.R;
        if (distToRoad(x, z) < 8 || em.injured.has(`${l.id}:s${s.seed}`)) continue;
        const stop = carNear(x, z);
        list.push({ x, z, h: Math.atan2(-Math.sin(a) * Math.sign(s.w), Math.cos(a) * Math.sign(s.w)), arch: s.arch, seed: s.seed, mode: stop ? 'stand' : 'walk' });
        peds.push({ id: `${l.id}:s${s.seed}`, x, z, color: '#2b3a55' });
      }
      for (const g of plan.groups) { list.push({ ...g, mode: 'talk' }); peds.push({ id: `${l.id}:g${g.seed}`, x: g.x, z: g.z, color: '#2b3a55' }); }
      for (const w of plan.walkers) {
        const n = w.path.length - 1;
        const stop = carNear(...w.path[Math.round(w.u * n)]);
        if (!stop) { w.u += (w.dir * w.speed * dt) / (n * 3); if (w.u > 1) { w.u = 1; w.dir = -1; } if (w.u < 0) { w.u = 0; w.dir = 1; } }
        const fi = w.u * n, i0 = Math.min(n - 1, Math.floor(fi)), t = fi - i0, a = w.path[i0], b = w.path[i0 + 1];
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        list.push({ x, z, h: Math.atan2((b[0] - a[0]) * w.dir, (b[1] - a[1]) * w.dir), arch: w.arch, seed: w.seed, mode: stop ? 'stand' : 'walk' });
        peds.push({ id: `${l.id}:w${w.seed}`, x, z, color: '#2b3a55' });
      }
    }
    for (const pair of near.current.stops) for (const q of pair) list.push(q);
    batch.update(list, T);
  });
  return <primitive object={batch.group} />;
}

// ---------------------------------------------------------------- town entry / exit signs (Arabic + Latin)
const KEYS = Object.keys(NAMES);
function signCanvas(end) {
  const cols = 4, rows = Math.ceil(KEYS.length / cols);
  const c = document.createElement('canvas');
  c.width = 1024; c.height = rows * 128;
  const ctx = c.getContext('2d');
  KEYS.forEach((k, i) => {
    const x = (i % cols) * 256, y = Math.floor(i / cols) * 128;
    ctx.fillStyle = end ? '#ffffff' : '#1f5fae'; ctx.fillRect(x, y, 256, 128);
    ctx.strokeStyle = end ? '#111' : '#fff'; ctx.lineWidth = 5; ctx.strokeRect(x + 6, y + 6, 244, 116);
    ctx.fillStyle = end ? '#111' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = "700 40px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; ctx.fillText(NAMES[k][0], x + 128, y + 44, 230);
    ctx.font = "800 26px Manrope, 'Segoe UI', sans-serif"; ctx.fillText(NAMES[k][1].toUpperCase(), x + 128, y + 96, 230);
    if (end) { ctx.strokeStyle = '#c4161c'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(x + 18, y + 116); ctx.lineTo(x + 238, y + 12); ctx.stroke(); }
  });
  return { c, cols, rows };
}
function TownSigns({ end }) {
  const { panel, posts } = useMemo(() => {
    const { c, cols, rows } = signCanvas(end);
    const mat = atlasMaterial(c, cols, rows, 0.15);
    const list = SIGNS.filter((s) => s.kind === (end ? 'townEnd' : 'town') && KEYS.includes(s.node)).map((s) => ({ ...s, cell: KEYS.indexOf(s.node) }));
    const geo = new THREE.PlaneGeometry(4.2, 2.1);
    const cell = new Float32Array(Math.max(1, list.length));
    const panel = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    panel.count = list.length;
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6).translate(0, 1.8, 0), new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.7, roughness: 0.4 }), Math.max(1, list.length * 2));
    posts.count = list.length * 2;
    const d = new THREE.Object3D();
    list.forEach((s, i) => {
      d.position.set(s.x, 3.9, s.z); d.rotation.set(0, s.h, 0); d.updateMatrix(); panel.setMatrixAt(i, d.matrix); cell[i] = s.cell;
      [-1.6, 1.6].forEach((o, k) => { d.position.set(s.x + Math.cos(s.h) * o, 0, s.z - Math.sin(s.h) * o); d.updateMatrix(); posts.setMatrixAt(i * 2 + k, d.matrix); });
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
    panel.computeBoundingSphere(); posts.computeBoundingSphere();
    return { panel, posts };
  }, []);
  return <group><primitive object={panel} /><primitive object={posts} /></group>;
}

export default function Life() {
  return (
    <group>
      <Traffic />
      <Passengers />
      <Pedestrians />
      <TownSigns />
      <TownSigns end />
    </group>
  );
}
