// Riding as a passenger: taxi, shared taxi (taxi collectif), city bus or louage. The vehicle drives the
// real road route (GPS router) in the right-hand lane; the camera follows it; the passenger can
// fast-forward. At the destination the player steps out on foot. The player's own car stays parked.
import { create } from 'zustand';
import { ROADS, closedEdges } from '../data/roads.js';
import { walker, useFoot } from './onfoot.js';
import { useGame } from '../store/useGame.js';
import { L } from '../i18n/core.js';
import { charge } from './trafficControl.js';
import { collidersNear } from './world.js';

export const ride = { active: false, x: 0, z: 0, h: 0, model: 'taxi', color: null, plate: 3, path: null, cum: null, s: 0, len: 0, speed: 0, ff: 1, info: null };
export const useRide = create(() => ({ ride: null }));

// ---- routing that stays on the asphalt: snap both ends onto their road, follow the road geometry to a
// junction, then the shortest junction-to-junction chain (closed roads avoided)
function snap(x, z) {
  let best = null;
  ROADS.forEach((r, ri) => {
    let cum = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L)));
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) best = { ri, i, t, s: cum + L * t, x: px, z: pz, d };
      cum += L;
    }
  });
  return best;
}
// polyline of road ri between arc positions (a -> b, either direction)
function sub(ri, sn, toEnd) {
  const pts = ROADS[ri].pts, out = [[sn.x, sn.z]];
  if (toEnd) for (let i = sn.i + 1; i < pts.length; i++) out.push(pts[i]);
  else for (let i = sn.i; i >= 0; i--) out.push(pts[i]);
  return out;
}
const ADJ = {};
ROADS.forEach((r) => { (ADJ[r.a] ||= []).push({ to: r.b, L: r.len, pts: r.pts, key: r.key }); (ADJ[r.b] ||= []).push({ to: r.a, L: r.len, pts: [...r.pts].reverse(), key: r.key }); });
function dijkstra(srcs) {
  const dist = {}, prev = {}, done = new Set();
  srcs.forEach(([n, c]) => { if (dist[n] === undefined || c < dist[n]) dist[n] = c; });
  for (;;) {
    let u = null, ud = Infinity;
    for (const k in dist) if (!done.has(k) && dist[k] < ud) { ud = dist[k]; u = k; }
    if (!u) break;
    done.add(u);
    for (const e of ADJ[u] || []) {
      if (closedEdges.has(e.key)) continue;
      const nd = ud + e.L;
      if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { from: u, pts: e.pts }; }
    }
  }
  return { dist, prev };
}
export function roadPath(from, to) {
  const A = snap(from.x, from.z), B = snap(to.x, to.z);
  if (!A || !B) return [[from.x, from.z], [to.x, to.z]];
  if (A.ri === B.ri) {
    const pts = ROADS[A.ri].pts, out = [[from.x, from.z], [A.x, A.z]];
    if (A.s <= B.s) for (let i = A.i + 1; i <= B.i; i++) out.push(pts[i]);
    else for (let i = A.i; i > B.i; i--) out.push(pts[i]);
    out.push([B.x, B.z], [to.x, to.z]);
    return out;
  }
  const ra = ROADS[A.ri], rb = ROADS[B.ri];
  // leave the start road towards either end
  const { dist, prev } = dijkstra([[ra.a, A.s], [ra.b, ra.len - A.s]]);
  // arrive on the destination road from either end
  const viaA = (dist[rb.a] ?? Infinity) + B.s, viaB = (dist[rb.b] ?? Infinity) + (rb.len - B.s);
  const endNode = viaA <= viaB ? rb.a : rb.b;
  const chain = [];
  let cur = endNode, guard = 0;
  while (prev[cur] && guard++ < 500) { chain.unshift(prev[cur].pts); cur = prev[cur].from; }
  const startNode = cur;
  const out = [[from.x, from.z], ...sub(A.ri, A, startNode === ra.b)];
  chain.forEach((seg) => out.push(...seg));
  const tail = sub(B.ri, B, endNode === rb.b).reverse();
  out.push(...tail, [to.x, to.z]);
  return out;
}

export function startRide({ mode, model, color, from, to, fare, payOnArrival, plate }) {
  const path = roadPath(from, to);
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  Object.assign(ride, { active: true, path, cum, s: 0, len: cum[cum.length - 1], speed: 0, ff: 1, model, color, plate: plate ?? 5, x: from.x, z: from.z, h: 0,
    info: { mode, to, fare, payOnArrival } });
  walker.hidden = true; walker.visible = false;
  useFoot.setState({ prompt: null });
  useRide.setState({ ride: { mode, toName: to.name, fare, progress: 0, km: ride.len / 1000 } });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
}
export const setFastForward = (on) => { ride.ff = on ? 8 : 1; };

function at(s) {
  const { path, cum } = ride;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const a = path[i - 1], b = path[i], seg = cum[i] - cum[i - 1] || 1, t = Math.min(1, Math.max(0, (s - cum[i - 1]) / seg));
  const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx, dz };
}
let uiT = 0;
export function tickRide(dt) {
  if (!ride.active) return;
  const cruise = ride.model === 'bus' ? 15 : 22;
  const remain = ride.len - ride.s;
  const target = remain < 30 ? Math.max(3, remain * 0.6) : ride.s < 20 ? 8 : cruise;
  ride.speed += (target - ride.speed) * Math.min(1, dt * 1.5);
  ride.s = Math.min(ride.len, ride.s + ride.speed * dt * ride.ff);
  const p = at(ride.s);
  // right-hand lane (3.3 m from the centre line), smooth heading
  const L2 = Math.hypot(p.dx, p.dz) || 1, fx = p.dx / L2, fz = p.dz / L2;
  const lane = ride.s > 8 && remain > 8 ? 3.3 : 0;
  ride.x = p.x - fz * lane; ride.z = p.z + fx * lane;
  const h = Math.atan2(fx, fz);
  let dh = h - ride.h; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
  ride.h += dh * Math.min(1, dt * 6);
  walker.x = ride.x; walker.z = ride.z;
  uiT += dt;
  if (uiT > 0.25) { uiT = 0; const r = useRide.getState().ride; if (r) useRide.setState({ ride: { ...r, progress: ride.s / ride.len } }); }
  if (ride.s >= ride.len - 0.5) arrive();
}
function arrive() {
  const { info } = ride;
  ride.active = false;
  // step out beside the vehicle, on a free spot
  const rx = Math.cos(ride.h), rz = -Math.sin(ride.h);
  let x = ride.x + rx * 2.2, z = ride.z + rz * 2.2;
  for (let k = 0; k < 12; k++) {
    const c = collidersNear(x, z);
    if (!c.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r || 1) + 0.5)) break;
    x += rx * 1.2; z += rz * 1.2;
  }
  Object.assign(walker, { x, z, h: ride.h, hidden: false, visible: true, active: true, speed: 0 });
  useFoot.setState({ active: true });
  useRide.setState({ ride: null });
  const s = useGame.getState();
  if (info.payOnArrival && info.fare) charge(info.fare, 'fare');
  s.toast(L(`Arrived · ${info.to.name}`, `وصلت · ${info.to.name}`), info.payOnArrival ? L(`Fare paid: ${info.fare} DT`, `دُفعت الأجرة: ${info.fare} د.ت`) : L('Have a good day', 'يوماً سعيداً'), 'gps');
  window.dispatchEvent(new CustomEvent('carthago-arrived'));
}
