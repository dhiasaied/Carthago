// World-wide structural QA for the procedural architecture (runs in node or in the browser).
// For every governorate it counts:
//   floating  · elements above ground with nothing under them (orphan roofs, domes, tanks, lanterns...)
//   offLand   · buildings whose footprint pokes out over the sea
//   overlaps  · buildings of different landmarks intersecting each other
//   onRoad    · ground structures sitting on the asphalt
//   unsolid   · buildings without a solid collider
import { distToRoad } from '../data/roads.js';
import { isLand } from '../data/geo.js';

const top = (e) => (e.h != null ? (e.y || 0) + e.h : e.y + e.sy);
const half = (e) => (e.w != null ? Math.max(e.w, e.d) / 2 : Math.max(e.sx, e.sz) / 2);

export function obbOf(e) {
  // signs have only w/h: give them a thin depth (NaN extents would make every overlap test pass)
  const w = e.w ?? e.sx ?? 0.3, d = e.d ?? e.sz ?? 0.3;
  return { x: e.x, z: e.z, hw: w / 2, hd: d / 2, ry: e.ry || 0 };
}
// 2D separating-axis test between two oriented rectangles (shrunk by `pad` metres)
export function obbOverlap(a, b, pad = 0.3) {
  const axes = [a.ry, a.ry + Math.PI / 2, b.ry, b.ry + Math.PI / 2];
  for (const t of axes) {
    const ux = Math.cos(t), uz = -Math.sin(t);
    const proj = (o) => {
      const c = (o.x * ux + o.z * uz);
      const ex = Math.abs((o.hw - pad) * (Math.cos(o.ry) * ux - Math.sin(o.ry) * uz)) + Math.abs((o.hd - pad) * (Math.sin(o.ry) * ux + Math.cos(o.ry) * uz));
      return [c - ex, c + ex];
    };
    const [a0, a1] = proj(a), [b0, b1] = proj(b);
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}

export function worldReport(LANDMARKS) {
  const out = {};
  const row = (gov) => (out[gov] ||= { floating: 0, offLand: 0, overlaps: 0, onRoad: 0, unsolid: 0, buildings: 0 });
  const grid = new Map();
  LANDMARKS.forEach((l, li) => {
    const r = row(l.gov);
    const all = [...l.blds, ...l.prims.filter((p) => p.g !== 'disc')];
    all.forEach((e) => {
      const y = e.y || 0;
      if (y > 0.6) {
        const hs = half(e) + 2.5;
        const ok = all.some((o) => o !== e && top(o) >= y - 0.6 && (o.y || 0) < y && Math.hypot(o.x - e.x, o.z - e.z) <= hs + half(o));
        if (!ok) r.floating++;
      }
    });
    l.blds.forEach((q) => {
      r.buildings++;
      const o = obbOf(q), cs = Math.cos(o.ry), sn = Math.sin(o.ry);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [q.x + a * o.hw * cs + b * o.hd * sn, q.z - a * o.hw * sn + b * o.hd * cs]);
      if (corners.some(([x, z]) => !isLand(x, z))) r.offLand++;
      if ((q.y || 0) === 0 && Math.max(q.w, q.d) <= 24 && distToRoad(q.x, q.z) < 4 + Math.min(q.w, q.d) / 2) r.onRoad++;
      if ((q.y || 0) === 0 && !l.colliders.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < 0.5 + (c.box ? 0 : 1) && (c.box ? Math.abs(c.hw * 2 - q.w) < 0.6 : true))) r.unsolid++;
      if ((q.y || 0) > 0) return;
      const k = Math.floor(q.x / 30) + ',' + Math.floor(q.z / 30);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const cell = grid.get((Math.floor(q.x / 30) + i) + ',' + (Math.floor(q.z / 30) + j));
        if (cell) for (const [lj, ob] of cell) if (lj !== li && obbOverlap(o, ob)) { r.overlaps++; break; }
      }
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([li, o]);
    });
  });
  const total = Object.values(out).reduce((a, r) => { Object.keys(r).forEach((k) => (a[k] = (a[k] || 0) + r[k])); return a; }, {});
  return { byGov: out, total };
}
