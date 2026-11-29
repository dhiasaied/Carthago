// National road network (simplified) + GPS routing.
import { toWorld } from './geo.js';

const N = {
  tabarka: [8.758, 36.94], jendouba: [8.78, 36.5], ghardimaou: [8.44, 36.45], aindraham: [8.69, 36.78],
  beja: [9.18, 36.73], medjez: [9.61, 36.65], testour: [9.44, 36.55], dougga: [9.22, 36.43], bizerte: [9.86, 37.26],
  mateur: [9.66, 37.04], tunis: [10.18, 36.8], carthage: [10.32, 36.85], sidibou: [10.335, 36.865], ariana: [10.19, 36.86],
  raoued: [10.22, 36.94], benarous: [10.22, 36.75], hammamlif: [10.33, 36.725], manouba: [10.1, 36.81], tebourba: [9.84, 36.82],
  zaghouan: [10.14, 36.4], elfahs: [9.9, 36.37], kef: [8.71, 36.17], siliana: [9.37, 36.08], makthar: [9.2, 35.86],
  grombalia: [10.5, 36.6], nabeul: [10.73, 36.46], hammamet: [10.6, 36.41], kelibia: [11.08, 36.84], haouaria: [11.0, 37.03],
  enfidha: [10.38, 36.13], hergla: [10.5, 36.03], sousse: [10.62, 35.83], kantaoui: [10.59, 35.89], monastir: [10.82, 35.77],
  moknine: [10.9, 35.63], mahdia: [11.05, 35.5], eljem: [10.71, 35.3], sfax: [10.75, 34.74], kerkennah: [11.18, 34.7],
  kairouan: [10.1, 35.68], sbeitla: [9.12, 35.24], kasserine: [8.84, 35.17], thala: [8.67, 35.57], sidibouzid: [9.485, 35.04],
  meknassy: [9.6, 34.61], gafsa: [8.78, 34.42], metlaoui: [8.4, 34.32], tozeur: [8.13, 33.92], nefta: [7.88, 33.87],
  chebika: [7.94, 34.31], kebili: [8.97, 33.7], douz: [9.02, 33.46], ksarghilane: [9.62, 32.99], gabes: [10.09, 33.88],
  elhamma: [9.8, 33.89], matmata: [10.0, 33.545], mareth: [10.3, 33.62], medenine: [10.5, 33.35], zarzis: [11.1, 33.5],
  kantara: [10.98, 33.67], houmtsouk: [10.86, 33.87], bengardane: [11.22, 33.14], tataouine: [10.45, 32.93],
  chenini: [10.26, 32.91], ouledsoltane: [10.42, 32.8], remada: [10.4, 32.31], erg: [9.65, 31.3], borj: [9.55, 30.4],
};

const E = [
  ['tabarka', 'aindraham'], ['aindraham', 'jendouba'], ['jendouba', 'ghardimaou'], ['jendouba', 'beja'], ['beja', 'medjez'],
  ['medjez', 'tebourba'], ['tebourba', 'manouba'], ['manouba', 'tunis'], ['tunis', 'ariana'], ['ariana', 'raoued'],
  ['tunis', 'carthage'], ['carthage', 'sidibou'], ['tunis', 'benarous'], ['benarous', 'hammamlif'], ['hammamlif', 'grombalia'],
  ['grombalia', 'nabeul'], ['grombalia', 'hammamet'], ['nabeul', 'hammamet'], ['nabeul', 'kelibia'], ['kelibia', 'haouaria'],
  ['ariana', 'mateur'], ['mateur', 'bizerte'], ['mateur', 'beja'], ['medjez', 'testour'], ['testour', 'dougga'],
  ['dougga', 'kef'], ['jendouba', 'kef'], ['dougga', 'siliana'], ['siliana', 'makthar'], ['kef', 'thala'],
  ['benarous', 'zaghouan'], ['zaghouan', 'elfahs'], ['elfahs', 'siliana'], ['hammamet', 'enfidha'], ['enfidha', 'hergla'],
  ['hergla', 'kantaoui'], ['kantaoui', 'sousse'], ['sousse', 'monastir'], ['monastir', 'moknine'], ['moknine', 'mahdia'],
  ['sousse', 'eljem'], ['mahdia', 'eljem'], ['eljem', 'sfax'], ['sfax', 'kerkennah'], ['enfidha', 'kairouan'],
  ['sousse', 'kairouan'], ['zaghouan', 'kairouan'], ['makthar', 'kairouan'], ['kairouan', 'sbeitla'], ['makthar', 'sbeitla'],
  ['thala', 'kasserine'], ['sbeitla', 'kasserine'], ['kairouan', 'sidibouzid'], ['sbeitla', 'sidibouzid'],
  ['sidibouzid', 'meknassy'], ['meknassy', 'sfax'], ['sidibouzid', 'gafsa'], ['kasserine', 'gafsa'], ['meknassy', 'gafsa'],
  ['gafsa', 'metlaoui'], ['metlaoui', 'tozeur'], ['metlaoui', 'chebika'], ['chebika', 'tozeur'], ['tozeur', 'nefta'],
  ['tozeur', 'kebili'], ['kebili', 'douz'], ['kebili', 'elhamma'], ['elhamma', 'gabes'], ['sfax', 'gabes'],
  ['gafsa', 'elhamma'], ['gabes', 'matmata'], ['douz', 'matmata'], ['douz', 'ksarghilane'], ['gabes', 'mareth'],
  ['mareth', 'medenine'], ['medenine', 'zarzis'], ['zarzis', 'kantara'], ['kantara', 'houmtsouk'], ['zarzis', 'bengardane'],
  ['medenine', 'bengardane'], ['medenine', 'tataouine'], ['tataouine', 'chenini'], ['tataouine', 'ouledsoltane'],
  ['tataouine', 'remada'], ['ksarghilane', 'chenini'], ['remada', 'erg'], ['erg', 'borj'], ['ksarghilane', 'erg'],
  ['houmtsouk', 'gabes'],
];

export const ROAD_NODES = Object.fromEntries(Object.entries(N).map(([k, [lon, lat]]) => [k, toWorld(lon, lat)]));

// Gently bend each road with a midpoint offset so it doesn't look ruler-straight.
function bend(a, b, seed) {
  const pts = [a];
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const nx = -dz / L, nz = dx / L;
  const steps = Math.max(2, Math.round(L / 120));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const off = Math.sin(t * Math.PI) * Math.sin(seed * 12.9898 + t * 3.1) * Math.min(60, L * 0.06);
    pts.push([a[0] + dx * t + nx * off, a[1] + dz * t + nz * off]);
  }
  pts.push(b);
  return pts;
}

// Tunisian autoroutes (divided, 110 km/h, tolled): A1 Tunis–Sousse–Sfax–Gabes, A3 Tunis–Medjez–Beja, A4 Tunis–Bizerte
const AUTO = {
  A1: ['tunis|benarous', 'benarous|hammamlif', 'hammamlif|grombalia', 'grombalia|hammamet', 'hammamet|enfidha', 'enfidha|hergla', 'hergla|kantaoui', 'kantaoui|sousse', 'sousse|eljem', 'eljem|sfax', 'sfax|gabes'],
  A3: ['manouba|tunis', 'tebourba|manouba', 'medjez|tebourba', 'beja|medjez'],
  A4: ['tunis|ariana', 'ariana|mateur', 'mateur|bizerte'],
};
export const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const AUTO_OF = {};
Object.entries(AUTO).forEach(([name, list]) => list.forEach((k) => { const [a, b] = k.split('|'); AUTO_OF[edgeKey(a, b)] = name; }));
export const ROADS = E.map(([a, b], i) => {
  const pts = bend(ROAD_NODES[a], ROAD_NODES[b], i + 1);
  let len = 0;
  for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return { a, b, pts, len, key: edgeKey(a, b), auto: AUTO_OF[edgeKey(a, b)] || null };
});
// edges currently closed (roadworks, accidents): GPS and AI traffic avoid them
export const closedEdges = new Map(); // key -> reason

// Segment grid for fast "on road" queries.
export const ROAD_WIDTH = 14;
const CELL = 100;
const grid = new Map();
const SEGS = [];
ROADS.forEach((r) => {
  for (let i = 0; i < r.pts.length - 1; i++) {
    const s = { ax: r.pts[i][0], az: r.pts[i][1], bx: r.pts[i + 1][0], bz: r.pts[i + 1][1] };
    SEGS.push(s);
    const minX = Math.floor((Math.min(s.ax, s.bx) - 20) / CELL), maxX = Math.floor((Math.max(s.ax, s.bx) + 20) / CELL);
    const minZ = Math.floor((Math.min(s.az, s.bz) - 20) / CELL), maxZ = Math.floor((Math.max(s.az, s.bz) + 20) / CELL);
    for (let gx = minX; gx <= maxX; gx++) for (let gz = minZ; gz <= maxZ; gz++) {
      const k = gx + ',' + gz;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(s);
    }
  }
});

export function distToRoad(x, z) {
  const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const list = grid.get(k);
  if (!list) return Infinity;
  let best = Infinity;
  for (const s of list) {
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t));
    if (d < best) best = d;
  }
  return best;
}
export const onRoad = (x, z) => distToRoad(x, z) < ROAD_WIDTH * 0.6;

// ---- GPS: Dijkstra over the road graph, from the nearest node to the car to the nearest node to the target.
const adj = {};
ROADS.forEach((r) => {
  let L = 0;
  for (let i = 0; i < r.pts.length - 1; i++) L += Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
  // autoroutes are faster (110 vs 90 km/h): GPS prefers them, like a real navigator
  const cost = r.auto ? L / 1.22 : L;
  (adj[r.a] ||= []).push({ to: r.b, L: cost, pts: r.pts, key: r.key });
  (adj[r.b] ||= []).push({ to: r.a, L: cost, pts: [...r.pts].reverse(), key: r.key });
});

function nearestNode(x, z) {
  let best = null, bd = Infinity;
  for (const [k, [nx, nz]] of Object.entries(ROAD_NODES)) {
    const d = Math.hypot(nx - x, nz - z);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

export function routeBetween(from, to) {
  const s = nearestNode(from[0], from[1]);
  const t = nearestNode(to[0], to[1]);
  const direct = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (s === t || direct < 250) return [from, to];
  const dist = { [s]: 0 }, prev = {}, done = new Set();
  const keys = Object.keys(ROAD_NODES);
  while (true) {
    let u = null, ud = Infinity;
    for (const k of keys) if (!done.has(k) && dist[k] !== undefined && dist[k] < ud) { ud = dist[k]; u = k; }
    if (!u || u === t) break;
    done.add(u);
    for (const e of adj[u] || []) {
      if (closedEdges.has(e.key)) continue; // detour around closed roads
      const nd = ud + e.L;
      if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { from: u, pts: e.pts }; }
    }
  }
  if (!prev[t]) return [from, to];
  const chain = [];
  let cur = t;
  while (cur !== s) { chain.unshift(prev[cur].pts); cur = prev[cur].from; }
  const pts = [from];
  chain.forEach((seg) => pts.push(...seg));
  pts.push(to);
  return pts;
}
