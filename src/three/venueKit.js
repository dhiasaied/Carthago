// Geometry for venues: every venue is described as parts in its local frame (x along the road,
// z towards the road, y up; front edge at z = +d/2), merged into a handful of vertex-coloured meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRANDS, storeBuilding, storeInterior, STORE_LAYOUT, BARBER, FUEL_BRANDS, FUEL_LAYOUT } from '../data/venues.js';
import { FUELS, FUEL_KEYS } from '../game/carcare.js';
import { STORE_AISLES, AISLES } from '../data/products.js';

function rng(seed) { let s = seed >>> 0 || 9; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hashStr = (str) => [...str].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

// part: { s: 'box'|'cyl'|'cone', p: [x, y(bottom), z], z: [sx, sy, sz], c: colour, m: 'o'|'g'|'e'|'r', ry }
const B = (x, y, z, sx, sy, sz, c, m = 'o', ry = 0, rx = 0) => ({ s: 'box', p: [x, y, z], z: [sx, sy, sz], c, m, ry, rx });
const CY = (x, y, z, r, h, c, m = 'o', seg = 10) => ({ s: 'cyl', p: [x, y, z], z: [r, h, r], c, m, seg });
const CO = (x, y, z, r, h, c, m = 'o') => ({ s: 'cone', p: [x, y, z], z: [r, h, r], c, m });

function geo(p) {
  let g;
  if (p.s === 'cyl') g = new THREE.CylinderGeometry(p.z[0], p.z[0], p.z[1], p.seg || 10).translate(0, p.z[1] / 2, 0);
  else if (p.s === 'cone') g = new THREE.ConeGeometry(p.z[0], p.z[1], 10).translate(0, p.z[1] / 2, 0);
  else g = new THREE.BoxGeometry(p.z[0], p.z[1], p.z[2]).translate(0, p.z[1] / 2, 0);
  if (p.rx) g.rotateX(p.rx);
  if (p.ry) g.rotateY(p.ry);
  g.translate(p.p[0], p.p[1], p.p[2]);
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(p.c), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
export function mergeParts(parts) {
  const by = { o: [], g: [], e: [], r: [] };
  parts.forEach((p) => by[p.m || 'o'].push(geo(p)));
  const out = {};
  Object.entries(by).forEach(([k, l]) => { if (l.length) out[k] = mergeGeometries(l); });
  return out;
}
export const MATS = {
  o: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 }),
  r: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.1 }),
  g: new THREE.MeshPhysicalMaterial({ color: '#9fc3d6', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }),
  e: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};

// ---- signs (canvas textures), bilingual
export function signTexture({ w = 1024, h = 256, bg = '#fff', fg = '#111', lines = [], border = null, stripe = null }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (stripe) { x.fillStyle = stripe; x.fillRect(0, h - h * 0.12, w, h * 0.12); }
  if (border) { x.strokeStyle = border; x.lineWidth = h * 0.06; x.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach(([txt, size, y, font = 'en', color = fg, weight = 900]) => {
    x.fillStyle = color;
    x.font = `${weight} ${size}px ${font === 'ar' ? "'Noto Kufi Arabic'" : "Manrope, 'Noto Kufi Arabic'"}, sans-serif`;
    x.fillText(txt, w / 2, y, w - 40);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ================================================================== layouts
const ASPHALT = '#4d5056', PAVE = '#b9b2a4', WHITE = '#efefe9', LINE = '#f2f2ee', YEL = '#f2c200';
function lot(v, parts, color = ASPHALT) { parts.push(B(0, 0.01, 0, v.w, 0.05, v.d, color)); parts.push(B(0, 0.01, v.d / 2 - 0.3, v.w, 0.16, 0.3, '#c9c4b8')); }
function lampPost(parts, x, z) { parts.push(CY(x, 0, z, 0.1, 6.5, '#3a3d42')); parts.push(B(x, 6.3, z + 0.7, 0.15, 0.12, 1.5, '#3a3d42')); parts.push(B(x, 6.15, z + 1.3, 0.5, 0.15, 0.3, '#fff2c4', 'e')); }
function person(x, z, h, color, mode = 'stand') { return { x, z, h, color, mode }; }
const staff = (...a) => ({ ...person(...a), uniform: true });

// ---- supermarkets / hypermarkets
export function storeLayout(v) {
  const br = BRANDS[v.brand], b = storeBuilding(v), parts = [], signs = [], people = [], inter = [], parked = [], doors = [];
  const r = rng(hashStr(v.id));
  lot(v, parts);
  const front = b.bz + b.bd / 2, back = b.bz - b.bd / 2, H = b.bh;
  // floor, walls, fascia band, glazed front, roof
  parts.push(B(0, 0.04, b.bz, b.bw, 0.1, b.bd, '#d9d6cf'));
  const wallC = v.brand === 'carrefour' ? '#f4f4f2' : '#ece8de';
  parts.push(B(0, 0, back, b.bw, H, 0.4, wallC), B(-b.bw / 2, 0, b.bz, 0.4, H, b.bd, wallC), B(b.bw / 2, 0, b.bz, 0.4, H, b.bd, wallC));
  const door = v.kind === 'mini' ? 3 : 4.4, side = (b.bw - door) / 2;
  [-1, 1].forEach((sd) => {
    const cx = sd * (door / 2 + side / 2);
    parts.push(B(cx, 0, front, side, 0.6, 0.4, '#8a8f96'), B(cx, 0.6, front, side, 2.8, 0.1, '#9fc3d6', 'g'));
    for (let x = -side / 2; x <= side / 2; x += 2.4) parts.push(B(cx + x, 0.6, front, 0.12, 2.8, 0.2, '#6a6f76'));
  });
  parts.push(B(0, 3.4, front, b.bw, H - 3.4, 0.45, br.bg));                                   // fascia
  [-1, 1].forEach((sd) => parts.push(B(sd * b.bw / 2, H - 1.2, b.bz, 0.46, 1.2, b.bd, br.bg))); // side band
  parts.push(B(0, H, b.bz, b.bw + 0.4, 0.35, b.bd + 0.4, '#c9cbcf', 'r'));                     // roof slab
  parts.push(B(0, 3.3, front + 1.7, door + 3, 0.25, 3.2, br.accent));                          // entrance canopy
  [-1, 1].forEach((sd) => parts.push(CY(sd * (door / 2 + 1.3), 0, front + 3.1, 0.09, 3.3, '#8a8f96')));
  parts.push(B(0, H - 0.32, b.bz, b.bw - 0.5, 0.04, b.bd - 0.5, '#cfcdc6', 'e'));                  // suspended ceiling
  // ceiling lights
  for (let x = -b.bw / 2 + 4; x < b.bw / 2 - 2; x += 6) for (let z = back + 3; z < front - 2; z += 5) parts.push(B(x, H - 0.4, z, 2.4, 0.08, 0.5, '#fffdf2', 'e'));
  // shelves with products, fridges, tills
  storeInterior(v).forEach((it) => {
    if (it.kind === 'shelf') {
      const key = STORE_AISLES[it.aisle % STORE_AISLES.length], A = AISLES[key];
      parts.push(B(it.x, 0, it.z, it.w, 0.18, it.d, '#4a4d52'), B(it.x, 0.18, it.z, it.w, 1.9, 0.12, '#d9dbdf'));
      for (let lv = 0; lv < 4; lv++) {
        const y = 0.2 + lv * 0.45;
        parts.push(B(it.x, y, it.z, it.w, 0.04, it.d, '#c9ccd1'));
        // facings of real-size packs: same product repeated in short runs, varied heights
        for (let x = -it.w / 2 + 0.2; x < it.w / 2 - 0.2;) {
          const item = A.items[Math.floor(r() * A.items.length)], run = 2 + Math.floor(r() * 4);
          // real-ish pack proportions by packaging type
          const [pw, ph] = { carton: [0.09, 0.24], bottle: [0.09, 0.32], can: [0.08, 0.13], tube: [0.06, 0.18], jar: [0.09, 0.14], bag: [0.2, 0.3], box: [0.22, 0.26], tray: [0.2, 0.08], loaf: [0.3, 0.1], pack: [0.24, 0.2] }[item[6]] || [0.2, 0.22];
          for (let k = 0; k < run && x < it.w / 2 - 0.2; k++, x += pw + 0.03) for (const sd of [-1, 1]) {
            parts.push(B(it.x + x, y + 0.04, it.z + sd * 0.3, pw, ph, 0.3, item[4]));
            if (item[8]) parts.push(B(it.x + x, y + 0.04 + ph * 0.45, it.z + sd * 0.455, pw, ph * 0.25, 0.01, item[8]));   // brand-colour band
          }
          x += 0.06;
        }
      }
      parts.push(B(it.x - it.w / 2 - 0.1, 2.2, it.z, 0.2, 0.6, 1.0, A.color));                // aisle header
      inter.push({ id: `${v.id}:aisle${it.aisle}`, x: it.x - it.w * 0.25, z: it.z + 1.35, r: 2.6, kind: 'aisle', aisle: key });
    } else if (it.kind === 'fridge') {
      parts.push(B(it.x, 0, it.z, it.w, 2.2, it.d, '#f4f4f2'), B(it.x, 0.25, it.z + 0.52, it.w - 0.2, 1.8, 0.04, '#bfe3f2', 'g'), B(it.x, 2.05, it.z + 0.45, it.w - 0.4, 0.08, 0.06, '#e8fbff', 'e'));
      for (let x = -it.w / 2 + 0.5; x < it.w / 2; x += 0.8) for (let lv = 0; lv < 3; lv++) {
        const item = AISLES.fresh.items[Math.floor(r() * AISLES.fresh.items.length)];
        parts.push(B(it.x + x, 0.35 + lv * 0.55, it.z + 0.1, 0.6, 0.32, 0.5, item[4]));
      }
      inter.push({ id: `${v.id}:fridge`, x: it.x, z: it.z + 1.6, r: 3, kind: 'aisle', aisle: 'fresh' });
    } else {
      parts.push(B(it.x, 0, it.z, it.w, 0.9, it.d, '#5a5f66'), B(it.x, 0.9, it.z, 0.6, 0.04, it.d, '#1c1c1e'), B(it.x + 0.4, 0.9, it.z + 0.9, 0.35, 0.35, 0.3, '#2b2d31'));
      parts.push(B(it.x + 0.8, 1.6, it.z, 0.06, 0.4, 0.6, br.bg));
      people.push(staff(it.x + 1.1, it.z + 0.6, -Math.PI / 2, br.bg));                         // cashier
      inter.push({ id: `${v.id}:till${it.till}`, x: it.x - 1.2, z: it.z + 0.4, r: 2.2, kind: 'till' });
    }
  });
  // trolleys by the entrance, parking bays, lamps, parked cars
  for (let i = 0; i < (v.kind === 'mini' ? 2 : 6); i++) { const x = door / 2 + 3 + i * 0.55; parts.push(B(x, 0.35, front + 1.2, 0.5, 0.55, 0.9, '#b9bec4', 'o'), B(x, 0.9, front + 0.7, 0.5, 0.05, 0.05, br.bg)); }
  const p0 = front + 3.2, p1 = v.d / 2 - 1.5;
  for (let z = p0; z + 5 <= p1 + 0.01; z += 5.5) for (let x = -v.w / 2 + 2; x + 2.6 <= v.w / 2 - 1; x += 2.7) {
    parts.push(B(x, 0.06, z + 2.5, 0.1, 0.01, 5, LINE));
    if (Math.abs(x) > door && r() < 0.55) parked.push({ x: x + 1.35, z: z + 2.5, h: r() < 0.5 ? 0 : Math.PI });
  }
  for (let x = -v.w / 2 + 6; x < v.w / 2 - 4; x += 16) lampPost(parts, x, p0 - 1);
  // brand signs: fascia and roadside totem
  const tex = signTexture({ w: 1024, h: 256, bg: br.bg, fg: br.fg, lines: [[br.name, v.brand === 'mg' ? 150 : 120, 105, 'en', br.fg], [`${br.ar} · ${br.tag[0]}`, 46, 210, 'ar', br.accent === '#ffffff' ? br.fg : br.accent, 700]] });
  signs.push({ tex, x: 0, y: H - (H - 3.4) / 2, z: front + 0.24, w: Math.min(b.bw * 0.6, 18), h: Math.min(b.bw * 0.15, 4.5), emissive: 0.45 });
  parts.push(CY(-v.w / 2 + 3, 0, v.d / 2 - 2, 0.25, 7, '#5a5f66'));
  signs.push({ tex, x: -v.w / 2 + 3, y: 7.6, z: v.d / 2 - 2, w: 6, h: 1.5, emissive: 0.45, double: true });
  doors.push({ x: 0, z: front, w: door, h: 3 });
  // shoppers: walking the aisles, crossing the car park
  const aisles = storeInterior(v).filter((i) => i.kind === 'shelf');
  aisles.forEach((a, i) => people.push({ ...person(a.x, a.z + 1.4, Math.PI / 2, ['#2b3a55', '#7a2f2f', '#3b5a3a', '#c9a46a', '#f2f2f0'][i % 5], 'walk'), path: [[a.x - a.w / 2, a.z + 1.4], [a.x + a.w / 2, a.z + 1.4]], speed: 0.9 + r() * 0.4 }));
  for (let i = 0; i < (v.kind === 'mini' ? 1 : 4); i++) people.push({ ...person(0, front + 4, 0, ['#5a4a7a', '#8a5a3a', '#1c1c1c', '#d9d2c0'][i], 'walk'), path: [[0, front - 2], [0, front + 2], [-v.w / 4 + i * 6, p1 - 1]], speed: 1.1 });
  inter.push({ id: `${v.id}:deliver`, x: v.w / 2 - 4, z: v.d / 2 - 3, r: 3.5, kind: 'deliver' });
  return { parts, signs, people, inter, parked, doors, roofOver: { x: 0, z: b.bz, w: b.bw, d: b.bd } };
}

// ---- traditional souk: covered lane, shops both sides, reed roof
const TRADE_KEYS = ['textiles', 'slippers', 'pottery', 'spices', 'crafts', 'sweets', 'bread'];
export function soukLayout(v) {
  const parts = [], signs = [], people = [], inter = [];
  const r = rng(hashStr(v.id));
  const zb = -v.d / 2 + 2.2, zf = v.d / 2 - 6.8, laneA = zb + 3.6, laneB = zf - 3.6, lz = (laneA + laneB) / 2;
  lot(v, parts, PAVE);
  parts.push(B(0, 0.03, (zb + zf) / 2, v.w - 6, 0.06, zf - zb, '#b8a88a'));                                // cobbles
  const wallC = '#dccbaa';
  parts.push(B(0, 0, zb, v.w - 6, 4.3, 0.5, wallC));
  [-1, 1].forEach((sd) => parts.push(B(sd * (v.w / 4 + 1), 0, zf, v.w / 2 - 5, 4.3, 0.5, wallC)));
  // shops: partitions, counters, awnings and goods; merchants in front
  const shopsX = [];
  for (let x = -v.w / 2 + 5; x <= v.w / 2 - 5; x += 3.4) shopsX.push(x);
  [[zb, 1], [zf, -1]].forEach(([wz, dir]) => shopsX.forEach((x, i) => {
    if (dir < 0 && Math.abs(x) < 3) return;                                                               // the gate
    const zc = wz + dir * 1.8, trade = TRADE_KEYS[Math.floor(r() * TRADE_KEYS.length)];
    parts.push(B(x - 1.7, 0, zc, 0.15, 3.6, 3.4, '#cdbb98'));
    parts.push(B(x, 3.1, wz + dir * 3.75, 3.3, 0.08, 1.0, ['#b0201f', '#2c7a55', '#1f5fae', '#c9852a', '#7a2f5a'][i % 5], 'o', 0, dir * 0.25));
    parts.push(B(x, 0, wz + dir * 3.1, 2.6, 0.85, 0.7, '#7a5a3a'));                                       // counter
    if (trade === 'textiles') for (let k = 0; k < 7; k++) parts.push(B(x - 1.3 + k * 0.43, 0.5, wz + dir * 2.2, 0.38, 2.6, 0.05, ['#e85d1a', '#f2c200', '#2c9a55', '#c2306a', '#1f5fae', '#e8792a', '#6a2c91'][(k + i) % 7]));
    if (trade === 'slippers') for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) parts.push(B(x - 1.1 + j * 0.42, 0.6 + k * 0.6, wz + dir * 0.6, 0.32, 0.12, 0.5, ['#e8b33a', '#d98a2a', '#8a5a2b', '#c8001a'][(k + j) % 4]));
    if (trade === 'pottery') for (let k = 0; k < 5; k++) { parts.push(CY(x - 1 + k * 0.5, 0.85, wz + dir * 3.1, 0.18, 0.4, ['#1d63b0', '#2c7a55', '#b0613a'][k % 3])); parts.push(CO(x - 1 + k * 0.5, 1.25, wz + dir * 3.1, 0.12, 0.2, '#e9dcc0')); }
    if (trade === 'spices') for (let k = 0; k < 6; k++) parts.push(CO(x - 1.1 + k * 0.45, 0.85, wz + dir * 3.1, 0.2, 0.35, ['#d9531a', '#e8b33a', '#8a5a2a', '#3b8a3a', '#c94040', '#e0c070'][k]));
    if (trade === 'sweets') for (let k = 0; k < 4; k++) { parts.push(B(x - 1 + k * 0.66, 0.85, wz + dir * 3.1, 0.55, 0.06, 0.5, '#c9ccd1')); for (let m = 0; m < 4; m++) parts.push(B(x - 1.15 + k * 0.66 + (m % 2) * 0.22, 0.91, wz + dir * (3.0 + Math.floor(m / 2) * 0.2), 0.16, 0.07, 0.14, ['#b8862e', '#d9aa3f', '#e8a23a', '#efd08a'][k])); }
    if (trade === 'bread') { parts.push(B(x, 0, wz + dir * 1.2, 1.6, 1.6, 1.4, '#c9b48a')); parts.push(B(x, 0.6, wz + dir * 1.95, 0.6, 0.5, 0.05, '#ff7a1a', 'e')); for (let k = 0; k < 6; k++) parts.push(CY(x - 1.1 + k * 0.44, 0.85, wz + dir * 3.1, 0.18, 0.06, ['#c98a3a', '#e6c27a'][k % 2])); }
    if (trade === 'crafts') for (let k = 0; k < 4; k++) { parts.push(B(x - 0.9 + k * 0.6, 2.3, wz + dir * 3.5, 0.3, 0.45, 0.3, '#d9aa3f')); parts.push(B(x - 0.9 + k * 0.6, 2.42, wz + dir * 3.5, 0.18, 0.2, 0.18, '#fff1c4', 'e')); }
    parts.push(B(x, 0, wz + dir * 1.1, 2.8, 0.06, 0.01, '#000'));
    const mz = wz + dir * 3.9;
    people.push(person(x + 1, mz, dir > 0 ? 0 : Math.PI, ['#f4f1e8', '#7a5a3a', '#2b3a55', '#efe9d6'][i % 4]));
    inter.push({ id: `${v.id}:shop${dir}:${i}`, x, z: mz + dir * 0.9, r: 2.0, kind: 'souk', trade });
  }));
  // reed roof over the lane (striped light like the photo), beams and hanging lamps
  for (let x = -v.w / 2 + 3.2; x < v.w / 2 - 3; x += 0.42) parts.push(B(x, 4.35, (zb + zf) / 2, 0.16, 0.05, zf - zb - 0.4, '#a98a5a'));
  for (let x = -v.w / 2 + 4; x < v.w / 2 - 3; x += 4) { parts.push(B(x, 4.25, (zb + zf) / 2, 0.16, 0.12, zf - zb, '#6b4a2f')); parts.push(B(x + 2, 3.6, lz, 0.2, 0.25, 0.2, '#fff1c4', 'e')); }
  // gates with signs
  const tex = signTexture({ w: 1024, h: 256, bg: '#1f4f7a', fg: '#fff', border: '#e8c46a', lines: [['SOUK', 120, 100], ['سوق', 90, 200, 'ar', '#e8c46a', 700]] });
  [[0, zf + 0.3, 0], [-v.w / 2 + 3, lz, Math.PI / 2], [v.w / 2 - 3, lz, -Math.PI / 2]].forEach(([x, z, ry]) => {
    const along = ry === 0;
    parts.push(B(x + (along ? -2.4 : 0), 0, z + (along ? 0 : -2.4), 0.8, 5.2, 0.8, '#cdb48a'), B(x + (along ? 2.4 : 0), 0, z + (along ? 0 : 2.4), 0.8, 5.2, 0.8, '#cdb48a'));
    parts.push(B(x, 5.0, z, along ? 6 : 0.9, 0.8, along ? 0.9 : 6, '#cdb48a'));
    signs.push({ tex, x, y: 5.4, z: z + (along ? 0.47 : 0), w: 3.4, h: 0.85, ry, emissive: 0.2, double: true });
  });
  for (let x = -v.w / 2 + 3; x <= v.w / 2 - 3; x += 1.6) parts.push(CY(x, 0, v.d / 2 - 1.2, 0.15, 0.8, '#3a3d42'));
  for (let i = 0; i < 9; i++) {
    const x0 = -v.w / 2 + 6 + r() * (v.w - 12);
    people.push({ ...person(x0, lz, Math.PI / 2, ['#2b3a55', '#7a2f2f', '#f4f1e8', '#3b5a3a', '#c9a46a', '#1c1c1c', '#5a4a7a'][i % 7], 'walk'), path: [[-v.w / 2 + 4, lz + (r() - 0.5) * 2], [v.w / 2 - 4, lz + (r() - 0.5) * 2]], speed: 0.8 + r() * 0.5, t: r() });
  }
  return { parts, signs, people, inter, parked: [], doors: [] };
}

// ---- stations: taxi rank, shared taxis, bus station, louage station
export function stationLayout(v) {
  const parts = [], signs = [], people = [], inter = [], slots = [];
  const r = rng(hashStr(v.id));
  lot(v, parts, v.type === 'louage' ? '#5a5c60' : ASPHALT);
  const shelter = (x, z, w = 7) => {
    parts.push(B(x, 0, z - 1.1, w, 2.4, 0.08, '#9fc3d6', 'g'), B(x, 2.4, z, w + 0.4, 0.15, 2.6, '#2b3340'));
    [-1, 1].forEach((sd) => parts.push(CY(x + sd * w / 2, 0, z + 1.1, 0.07, 2.4, '#5a5f66'), CY(x + sd * w / 2, 0, z - 1.1, 0.07, 2.4, '#5a5f66')));
    parts.push(B(x, 0.45, z - 0.6, w - 0.8, 0.08, 0.5, '#7a5a3a'));
    for (let i = 0; i < 3; i++) people.push(person(x - w / 3 + i * (w / 3), z - 0.1, 0, ['#2b3a55', '#f4f1e8', '#7a2f2f', '#c9a46a'][(i + 1) % 4]));
  };
  const guichet = (x, z) => {
    parts.push(B(x, 0, z, 8, 3.2, 5, '#ece8de'), B(x, 3.2, z, 8.6, 0.3, 5.6, '#2b3340'));
    for (let k = -1; k <= 1; k++) parts.push(B(x + k * 2.4, 1.0, z + 2.52, 1.6, 1.2, 0.04, '#9fc3d6', 'g'));
    const tex = signTexture({ w: 1024, h: 200, bg: '#1d4f9a', fg: '#fff', lines: [['TICKETS', 96, 80], ['شبّاك التذاكر', 64, 160, 'ar', '#ffe27a', 700]] });
    signs.push({ tex, x, y: 3.6, z: z + 2.85, w: 5, h: 1, emissive: 0.4 });
    people.push(staff(x, z + 1.6, 0, '#1d4f9a'));                                                     // clerk
    for (let i = 0; i < 3; i++) people.push(person(x + 0.2, z + 3.6 + i * 0.9, Math.PI, ['#3b5a3a', '#5a4a7a', '#d9d2c0'][i]));
    inter.push({ id: `${v.id}:guichet`, x, z: z + 3.4, r: 2.6, kind: 'guichet' });
  };
  if (v.type === 'taxi' || v.type === 'collectif') {
    const model = v.type === 'taxi' ? 'taxi' : 'collectif';
    shelter(-v.w / 2 + 5, -v.d / 2 + 3);
    const sign = signTexture({ w: 512, h: 256, bg: YEL, fg: '#111', border: '#111', lines: v.type === 'taxi' ? [['TAXI', 130, 95], ['تاكسي', 80, 195, 'ar', '#111', 700]] : [['SHARED TAXI', 70, 90], ['تاكسي جماعي', 76, 190, 'ar', '#111', 700]] });
    parts.push(CY(v.w / 2 - 3, 0, v.d / 2 - 2, 0.12, 4, '#3a3d42'));
    signs.push({ tex: sign, x: v.w / 2 - 3, y: 4.3, z: v.d / 2 - 2, w: 2, h: 1, emissive: 0.3, double: true });
    for (let i = 0, x = -v.w / 2 + 12; x <= v.w / 2 - 4; x += 3.6, i++) {
      parts.push(B(x - 1.8, 0.06, -2, 0.1, 0.01, 5.4, YEL));
      slots.push({ x, z: -2, model, color: model === 'taxi' ? '#f2c200' : '#f2c200', i });
    }
    for (let i = 0; i < 3; i++) people.push(person(-v.w / 2 + 14 + i * 1.2, 2.4, Math.PI * 0.6, ['#f4f1e8', '#1c1c1c', '#2b3a55'][i]));  // drivers chatting
  } else if (v.type === 'bus') {
    guichet(-v.w / 2 + 6, -v.d / 2 + 4);
    const plats = [-12, 2, 16];
    plats.forEach((x, i) => {
      parts.push(B(x, 0, -6, 10, 0.25, 1.2, '#cfcac0'));
      parts.push(B(x, 0.25, -6.4, 6, 2.4, 0.06, '#9fc3d6', 'g'), B(x, 2.65, -6, 6.4, 0.12, 1.6, '#2b3340'));
      slots.push({ x: x, z: -3.2, model: 'bus', color: '#f4f4f2', bus: true, i });
      for (let k = 0; k < 3; k++) people.push(person(x - 2 + k * 2, -6.2, 0, ['#2b3a55', '#f4f1e8', '#7a2f2f', '#3b5a3a'][(k + i) % 4]));
    });
    parts.push(CY(-v.w / 2 + 12, 0, -v.d / 2 + 2, 0.12, 3, '#3a3d42'), B(-v.w / 2 + 12, 2.2, -v.d / 2 + 2, 3.2, 1.6, 0.25, '#1c1c1e'));
    inter.push({ id: `${v.id}:board`, x: -v.w / 2 + 12, z: -v.d / 2 + 3.2, r: 2.4, kind: 'departures' });
    const t = signTexture({ w: 1024, h: 256, bg: '#1d4f9a', fg: '#fff', lines: [['BUS STATION', 100, 95], ['محطة الحافلات', 80, 195, 'ar', '#ffe27a', 700]] });
    signs.push({ tex: t, x: 0, y: 6.2, z: v.d / 2 - 1.5, w: 9, h: 2.25, emissive: 0.35, double: true });
    parts.push(CY(-4.5, 0, v.d / 2 - 1.5, 0.15, 6.2, '#3a3d42'), CY(4.5, 0, v.d / 2 - 1.5, 0.15, 6.2, '#3a3d42'));
  } else {
    // louage hall: blue steel columns, truss roof with skylights, hanging destination boards
    guichet(-v.w / 2 + 6, -v.d / 2 + 4);
    const x0 = -v.w / 2 + 6, x1 = v.w / 2 - 6, z0 = -v.d / 2 + 8, z1 = -2, cols = 5;
    for (let i = 0; i < cols; i++) { const x = x0 + i * ((x1 - x0) / (cols - 1)); [z1, z0].forEach((z) => parts.push(B(x, 0, z, 0.55, 7.4, 0.55, '#2f5fb0'))); }
    parts.push(B(0, 7.4, (z0 + z1) / 2, x1 - x0 + 8, 0.2, z1 - z0 + 8, '#8f949a', 'r'));
    for (let x = x0 - 3; x < x1 + 3; x += 6) parts.push(B(x, 7.25, (z0 + z1) / 2, 2.4, 0.08, z1 - z0 + 6, '#e9f2ff', 'e'));
    for (let x = x0; x <= x1; x += 2) parts.push(B(x, 6.6, (z0 + z1) / 2, 0.06, 0.8, z1 - z0 + 6, '#3a3d42'));
    [z0, z1].forEach((z) => parts.push(B(0, 7.0, z, x1 - x0 + 4, 0.35, 0.18, '#3a3d42')));
    const gw = (x1 - x0) / (cols - 1);
    for (let i = 0; i < 8; i++) {
      const x = x0 + (Math.floor(i / 2) + (i % 2 ? 0.7 : 0.3)) * gw;          // two bays between each pair of columns
      slots.push({ x, z: (z0 + z1) / 2, model: 'louage', color: '#f4f4f2', i, louage: true });
      parts.push(B(x, 5.4, (z0 + z1) / 2 + 2.2, 0.04, 1.6, 0.04, '#3a3d42'));
    }
    // cafe kiosk with parasols, like at every Tunisian station
    parts.push(B(v.w / 2 - 6, 0, -v.d / 2 + 4, 6, 2.8, 3.5, '#e8e2d2'));
    [-1, 1].forEach((sd) => { parts.push(CY(v.w / 2 - 6 + sd * 2.6, 0, -v.d / 2 + 8, 0.05, 2.5, '#ddd')); parts.push(CO(v.w / 2 - 6 + sd * 2.6, 2.3, -v.d / 2 + 8, 1.7, 0.7, sd > 0 ? '#1f5fae' : '#f4f4f2')); });
    inter.push({ id: `${v.id}:cafe`, x: v.w / 2 - 6, z: -v.d / 2 + 6.6, r: 2.6, kind: 'cafe' });
    const t = signTexture({ w: 1024, h: 256, bg: '#f4f4f2', fg: '#c8001a', border: '#c8001a', lines: [['LOUAGE STATION', 92, 95], ['محطة اللواج', 84, 195, 'ar', '#c8001a', 700]] });
    signs.push({ tex: t, x: 0, y: 8.4, z: z1 + 4, w: 10, h: 2.5, emissive: 0.25, double: true });
    for (let i = 0; i < 10; i++) people.push({ ...person(x0 + r() * (x1 - x0), 1 + r() * 3, r() * 6, ['#2b3a55', '#7a2f2f', '#f4f1e8', '#3b5a3a', '#c9a46a', '#1c1c1c'][i % 6], i % 3 ? 'stand' : 'walk'), path: i % 3 ? null : [[x0, 2], [x1, 2]], speed: 1, t: r() });
  }
  for (let x = -v.w / 2 + 4; x < v.w / 2; x += 14) lampPost(parts, x, v.d / 2 - 4);
  inter.push({ id: `${v.id}:deliver`, x: v.w / 2 - 4, z: v.d / 2 - 3, r: 3.2, kind: 'deliver' });
  return { parts, signs, people, inter, slots, parked: [], doors: [] };
}
// ---- barber shop (hallaq): two chairs, mirrors, a bench, the striped pole by the door
export function barberLayout(v) {
  const parts = [], signs = [], people = [], inter = [], doors = [];
  const b = BARBER, bz = b.bz(v), front = bz + b.bd / 2, back = bz - b.bd / 2, H = b.bh;
  lot(v, parts, PAVE);
  for (let x = -b.bw / 2 + 0.5; x < b.bw / 2; x += 1) for (let z = back + 0.5; z < front; z += 1) parts.push(B(x, 0.04, z, 1, 0.05, 1, (Math.round(x + z) % 2) ? '#f2f0ea' : '#2b2d31'));
  const wall = '#f1ece0';
  parts.push(B(0, 0, back, b.bw, H, 0.3, wall), B(-b.bw / 2, 0, bz, 0.3, H, b.bd, wall), B(b.bw / 2, 0, bz, 0.3, H, b.bd, wall));
  const side = (b.bw - b.door) / 2;
  [-1, 1].forEach((sd) => { const cx = sd * (b.door / 2 + side / 2); parts.push(B(cx, 0, front, side, 0.7, 0.3, '#7a5a3a'), B(cx, 0.7, front, side, 2.2, 0.08, '#9fc3d6', 'g')); });
  parts.push(B(0, 2.9, front, b.bw, H - 2.9, 0.32, '#1f4f7a'));                       // fascia
  parts.push(B(0, H, bz, b.bw + 0.3, 0.25, b.bd + 0.3, '#c9cbcf', 'r'));
  parts.push(B(0, H - 0.25, bz, b.bw - 0.4, 0.04, b.bd - 0.4, '#efeee8', 'e'));         // ceiling
  for (const x of [-2.5, 2.5]) parts.push(B(x, H - 0.3, bz, 1.6, 0.06, 0.4, '#fffdf2', 'e'));
  // mirrors and the counter along the back wall, two chairs facing them
  [-2.2, 1.2].forEach((x, i) => {
    parts.push(B(x, 1.0, back + 0.2, 1.3, 1.2, 0.04, '#cfe6f2', 'g'), B(x, 0.8, back + 0.35, 1.5, 0.08, 0.4, '#5a3a22'));
    parts.push(CY(x, 0, bz - 1.4, 0.25, 0.45, '#9aa0a6'), B(x, 0.45, bz - 1.4, 0.7, 0.15, 0.7, '#8a1d22'), B(x, 0.6, bz - 1.05, 0.7, 0.75, 0.12, '#8a1d22'));
    people.push(staff(x + 0.75, bz - 1.2, -Math.PI / 2, '#f4f4f2'));                   // barber in a white jacket
    inter.push({ id: `${v.id}:chair${i}`, x, z: bz - 0.4, r: 1.6, kind: 'barber' });
  });
  people.push(person(-2.2, bz - 1.4, Math.PI, '#2b3a55'));                              // a customer in the first chair
  parts.push(B(3.6, 0, front - 1.0, 1.6, 0.45, 0.45, '#5a3a22'));                      // waiting bench
  people.push(person(3.4, front - 1.0, Math.PI, '#7a2f2f'));
  // the striped barber pole
  for (let k = 0; k < 8; k++) parts.push(CY(b.door / 2 + 0.8, 0.6 + k * 0.18, front + 0.6, 0.11, 0.18, ['#c8001a', '#f4f4f2', '#1f4fa0', '#f4f4f2'][k % 4]));
  parts.push(CY(b.door / 2 + 0.8, 0, front + 0.6, 0.15, 0.6, '#3a3d42'));
  const tex = signTexture({ w: 1024, h: 256, bg: '#1f4f7a', fg: '#fff', border: '#e8c46a', lines: [['BARBER', 110, 98], ['حلّاق · حلاقة وتحسين اللحية', 58, 196, 'ar', '#e8c46a', 700]] });
  signs.push({ tex, x: 0, y: 2.9 + (H - 2.9) / 2, z: front + 0.17, w: 3.2, h: 0.66, emissive: 0.4 });
  doors.push({ x: 0, z: front, w: b.door, h: 2.6 });
  for (let i = 0; i < 2; i++) people.push({ ...person(-v.w / 2 + 2, v.d / 2 - 2, 0, ['#3b5a3a', '#c9a46a'][i], 'walk'), path: [[-v.w / 2 + 2, v.d / 2 - 1.5 - i], [v.w / 2 - 2, v.d / 2 - 1.5 - i]], speed: 1 });
  return { parts, signs, people, inter, parked: [], doors };
}
// ---- petrol station: canopy, pump islands and dispensers, shop and cashier, car washes, vidange bay,
// air station with tyre calibrator, vacuum posts, price totem. Live dispenser screens are drawn in Venues.jsx.
export function fuelLayout(v) {
  const br = FUEL_BRANDS[v.brand], F = FUEL_LAYOUT, parts = [], signs = [], people = [], inter = [], parked = [], doors = [];
  const r = rng(hashStr(v.id));
  lot(v, parts);
  // forecourt: lighter concrete under the canopy, painted entrance / exit lines
  parts.push(B(F.canopy.x, 0.03, F.canopy.z, F.canopy.w + 4, 0.04, F.canopy.d + 4, '#9a9b98'));
  [-1, 1].forEach((sd) => parts.push(B(sd * 16, 0.05, v.d / 2 - 1.5, 6, 0.01, 0.25, LINE)));
  // canopy with brand fascia and recessed lights
  const C = F.canopy;
  parts.push(B(C.x, C.h, C.z, C.w, 0.35, C.d, '#f2f2f0', 'r'));
  parts.push(B(C.x, C.h - 0.55, C.z + C.d / 2, C.w, 0.9, 0.2, br.bg), B(C.x, C.h - 0.55, C.z - C.d / 2, C.w, 0.9, 0.2, br.bg));
  parts.push(B(C.x - C.w / 2, C.h - 0.55, C.z, 0.2, 0.9, C.d, br.bg), B(C.x + C.w / 2, C.h - 0.55, C.z, 0.2, 0.9, C.d, br.bg));
  parts.push(B(C.x, C.h - 0.75, C.z + C.d / 2 + 0.11, C.w, 0.18, 0.02, br.accent));
  for (let x = C.x - C.w / 2 + 2; x < C.x + C.w / 2; x += 3.5) for (let z = C.z - C.d / 2 + 2; z < C.z + C.d / 2; z += 3.5) parts.push(B(x, C.h - 0.04, z, 1.2, 0.04, 1.2, '#fffdf2', 'e'));
  F.columns.forEach(([x, z]) => parts.push(B(x, 0, z, 0.55, C.h, 0.55, '#dcdcd8'), B(x, 0, z, 0.6, 1.0, 0.6, br.bg)));
  // islands and dispensers (body, brand crown, grade buttons, holsters and hoses on both faces)
  F.islands.forEach((is) => {
    parts.push(B(is.x, 0, is.z, is.len, 0.22, 1.2, '#d9d6cf'), B(is.x, 0.22, is.z, is.len - 0.2, 0.03, 1.0, '#f2c200'));
    for (const sx of [-1, 1]) parts.push(B(is.x + sx * (is.len / 2 - 0.6), 0.22, is.z, 0.35, 1.0, 0.35, '#f2c200'));
  });
  F.pumps.forEach((p) => {
    parts.push(B(p.x, 0.22, p.z, 1.1, 1.75, 0.62, '#e8e8e4'), B(p.x, 1.97, p.z, 1.14, 0.42, 0.66, br.bg), B(p.x, 0.22, p.z, 1.16, 0.25, 0.68, '#3a3d42'));
    [-1, 1].forEach((sd) => {
      FUEL_KEYS.forEach((k, i) => parts.push(B(p.x - 0.36 + i * 0.24, 1.05, p.z + sd * 0.32, 0.18, 0.07, 0.03, FUELS[k].color)));
      [-0.62, 0.62].forEach((ox) => {
        parts.push(B(p.x + ox, 0.95, p.z + sd * 0.2, 0.1, 0.32, 0.14, '#1c1c1e'));
        parts.push(B(p.x + ox * 1.05, 0.55, p.z + sd * 0.27, 0.05, 0.55, 0.05, '#111111'));
      });
      inter.push({ id: `${v.id}:pump${p.n}${sd > 0 ? 'a' : 'b'}`, x: p.x, z: p.z + sd * 1.7, r: 1.9, kind: 'pump', pump: p.n, side: sd });
    });
  });
  // shop with cashier and TPE card terminal, shelves, fridge
  const S = F.shop, sf = S.z + S.d / 2;
  parts.push(B(S.x, 0.04, S.z, S.w, 0.08, S.d, '#d9d6cf'));
  parts.push(B(S.x, 0, S.z - S.d / 2, S.w, S.h, 0.3, '#f1ece0'), B(S.x - S.w / 2, 0, S.z, 0.3, S.h, S.d, '#f1ece0'), B(S.x + S.w / 2, 0, S.z, 0.3, S.h, S.d, '#f1ece0'));
  [-1, 1].forEach((sd) => { const w = (S.w - 2.4) / 2, cx = S.x + sd * (1.2 + w / 2); parts.push(B(cx, 0, sf, w, 0.6, 0.3, '#8a8f96'), B(cx, 0.6, sf, w, 2.6, 0.08, '#9fc3d6', 'g')); });
  parts.push(B(S.x, 3.2, sf, S.w, S.h - 3.2, 0.3, br.bg), B(S.x, S.h, S.z, S.w + 0.3, 0.25, S.d + 0.3, '#c9cbcf', 'r'), B(S.x, S.h - 0.25, S.z, S.w - 0.4, 0.04, S.d - 0.4, '#efeee8', 'e'));
  parts.push(B(S.x + 2.6, 0, S.z - 1.0, 3.2, 1.0, 0.9, '#5a5f66'), B(S.x + 2.0, 1.0, S.z - 1.0, 0.25, 0.08, 0.18, '#1c1c1e'), B(S.x + 2.0, 1.08, S.z - 1.0, 0.18, 0.12, 0.03, '#1f8a3a', 'e'));
  for (let k = 0; k < 2; k++) {
    parts.push(B(S.x - 3 + k * 2.4, 0, S.z - 2.6, 1.8, 1.6, 0.5, '#d9dbdf'));
    for (let m = 0; m < 6; m++) parts.push(B(S.x - 3.7 + k * 2.4 + m * 0.28, 0.5 + (m % 3) * 0.4, S.z - 2.3, 0.2, 0.25, 0.2, ['#c8001a', '#1f5fae', '#f2c200', '#2c7a55'][(m + k) % 4]));
  }
  parts.push(B(S.x - 5.3, 0, S.z, 0.6, 2.1, 3, '#f4f4f2'), B(S.x - 5.0, 0.3, S.z, 0.04, 1.6, 2.6, '#bfe3f2', 'g'));
  people.push(staff(S.x + 2.6, S.z - 1.8, 0, br.bg));
  inter.push({ id: `${v.id}:cashier`, x: S.x + 2.6, z: S.z + 0.3, r: 2.0, kind: 'cashier' });
  doors.push({ x: S.x, z: sf, w: 2.4, h: 2.6 });
  // automatic car wash bay (the gantry, brushes and water are animated in Venues.jsx)
  const W = F.wash;
  [-1, 1].forEach((sd) => parts.push(B(W.x + sd * W.w / 2, 0, W.z, 0.3, W.h, W.d, '#e8e8e4')));
  parts.push(B(W.x, 0, W.z - W.d / 2, W.w, W.h, 0.3, '#e8e8e4'), B(W.x, W.h, W.z, W.w + 0.4, 0.3, W.d + 0.3, br.bg, 'r'));
  [-1, 1].forEach((sd) => parts.push(B(W.x + sd * (W.w / 2 - 0.4), 3.5, W.z, 0.12, 0.12, W.d - 0.4, '#8a8f96')));
  parts.push(B(W.x, 0.03, W.z, W.w - 0.6, 0.03, W.d - 0.4, '#5f6670'));
  for (let z = W.z - W.d / 2 + 1; z < W.z + W.d / 2; z += 1) parts.push(B(W.x, 0.06, z, W.w - 1, 0.01, 0.08, '#3a3d42'));
  parts.push(B(W.x - W.w / 2 - 0.8, 0, W.z + W.d / 2 - 1, 0.6, 1.4, 0.4, '#3a3d42'), B(W.x - W.w / 2 - 0.8, 1.0, W.z + W.d / 2 - 0.79, 0.4, 0.3, 0.02, '#4fc3f7', 'e'));
  inter.push({ id: `${v.id}:wash`, x: W.x - W.w / 2 - 0.8, z: W.z + W.d / 2 + 0.2, r: 1.8, kind: 'wash' });
  // manual jet-wash bay
  const MW = F.manual;
  [-1, 1].forEach((sd) => parts.push(B(MW.x + sd * MW.w / 2, 0, MW.z, 0.25, MW.h, MW.d, '#dcdcd8')));
  parts.push(B(MW.x, 0, MW.z - MW.d / 2, MW.w, MW.h, 0.25, '#dcdcd8'), B(MW.x, MW.h, MW.z, MW.w + 0.3, 0.25, MW.d + 0.3, '#2b3340', 'r'));
  parts.push(B(MW.x - MW.w / 2 + 0.35, 0.8, MW.z - 2, 0.4, 0.8, 0.3, '#f2c200'), B(MW.x - MW.w / 2 + 0.45, 1.6, MW.z - 2, 0.06, 0.06, 1.2, '#111111'));
  inter.push({ id: `${v.id}:manual`, x: MW.x - MW.w / 2 + 1.0, z: MW.z + MW.d / 2 - 0.5, r: 2.0, kind: 'manual' });
  // oil-change bay (vidange): lift arms, oil drainer, tyre rack, a mechanic
  const O = F.oil;
  [-1, 1].forEach((sd) => parts.push(B(O.x + sd * O.w / 2, 0, O.z, 0.3, O.h, O.d, '#ece8de')));
  parts.push(B(O.x, 0, O.z - O.d / 2, O.w, O.h, 0.3, '#ece8de'), B(O.x, O.h, O.z, O.w + 0.3, 0.25, O.d + 0.3, '#c9cbcf', 'r'));
  parts.push(B(O.x, 3.5, O.z + O.d / 2, O.w, 0.7, 0.15, br.bg));
  [-1, 1].forEach((sd) => parts.push(B(O.x + sd * 1.0, 0.04, O.z, 0.5, 0.12, 4.5, '#c8001a')));
  parts.push(CY(O.x + 2.6, 0, O.z - 2.6, 0.25, 1.2, '#f2c200'), B(O.x - 2.9, 0, O.z - 3, 0.6, 1.8, 1.6, '#3a3d42'));
  for (let k = 0; k < 4; k++) parts.push(CY(O.x - 2.9, 0.3 + k * 0.38, O.z - 3, 0.32, 0.2, '#151515'));
  people.push(staff(O.x - 1.8, O.z - 1.5, Math.PI / 2, '#1f4f7a'));
  inter.push({ id: `${v.id}:oil`, x: O.x, z: O.z + O.d / 2 + 1.0, r: 2.2, kind: 'oil' });
  // air station with digital tyre calibrator, vacuum posts
  const A = F.air;
  parts.push(B(A.x, 0, A.z, 0.6, 1.3, 0.5, '#1f5fae'), B(A.x, 1.3, A.z, 0.5, 0.35, 0.12, '#1c1c1e'), B(A.x, 1.35, A.z + 0.065, 0.36, 0.2, 0.01, '#7dff9a', 'e'));
  parts.push(CY(A.x + 0.35, 0.2, A.z, 0.06, 0.9, '#111111'));
  inter.push({ id: `${v.id}:air`, x: A.x, z: A.z + 1.0, r: 1.8, kind: 'air' });
  F.vacuum.forEach(([x, z], i) => {
    parts.push(B(x, 0, z, 0.55, 1.5, 0.55, '#c8001a'), B(x, 1.5, z, 0.65, 0.12, 0.65, '#f2f2f0'), CY(x - 0.35, 0.3, z, 0.05, 1.0, '#111111'));
    if (!i) inter.push({ id: `${v.id}:vacuum`, x: x - 1.0, z, r: 1.8, kind: 'vacuum' });
  });
  // parking bays and a couple of parked cars
  for (let x = 14; x <= 22; x += 2.8) parts.push(B(x, 0.06, 11.5, 0.1, 0.01, 5, LINE));
  if (r() < 0.8) parked.push({ x: 15.4, z: 11.5, h: r() < 0.5 ? 0 : Math.PI });
  if (r() < 0.6) parked.push({ x: 21, z: 11.5, h: Math.PI });
  // price totem and fascia signs
  const T = F.totem;
  parts.push(B(T.x, 0, T.z, 0.6, 7.5, 0.6, '#3a3d42'));
  const tex = signTexture({ w: 1024, h: 256, bg: br.bg, fg: br.fg, lines: [[br.name, br.name.length > 8 ? 96 : 130, 105, 'en', br.fg], [br.ar, 64, 205, 'ar', br.fg === '#ffffff' ? '#ffffff' : br.accent, 700]] });
  signs.push({ tex, x: C.x, y: C.h - 0.55, z: C.z + C.d / 2 + 0.12, w: Math.min(10, C.w * 0.55), h: 0.85, emissive: 0.4 });
  signs.push({ tex, x: T.x, y: 7.0, z: T.z + 0.31, w: 3.2, h: 0.8, emissive: 0.45, double: true });
  const prices = document.createElement('canvas'); prices.width = 512; prices.height = 512;
  {
    const x = prices.getContext('2d'); x.fillStyle = '#16181c'; x.fillRect(0, 0, 512, 512); x.textBaseline = 'middle';
    FUEL_KEYS.forEach((k, i) => {
      const y = 70 + i * 120;
      x.fillStyle = FUELS[k].color; x.fillRect(16, y - 46, 14, 92);
      x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = '800 40px Manrope, sans-serif'; x.fillText(FUELS[k].en, 46, y - 18);
      x.font = "700 30px 'Noto Kufi Arabic', sans-serif"; x.fillStyle = '#cfd3d8'; x.fillText(FUELS[k].ar, 46, y + 26);
      x.textAlign = 'right'; x.fillStyle = '#ff3b30'; x.font = "900 54px 'Courier New', monospace"; x.fillText(FUELS[k].price.toFixed(3), 496, y);
    });
  }
  const pt = new THREE.CanvasTexture(prices); pt.colorSpace = THREE.SRGBColorSpace;
  signs.push({ tex: pt, x: T.x, y: 4.6, z: T.z + 0.31, w: 2.8, h: 2.8, emissive: 0.5, double: true });
  people.push(person(-8, 11.2, Math.PI, '#2b3a55'), person(A.x + 0.8, A.z + 0.6, -Math.PI / 2, '#7a2f2f'));
  inter.push({ id: `${v.id}:deliver`, x: 18, z: 14, r: 3.2, kind: 'deliver' });
  return { parts, signs, people, inter, parked, doors, fuel: true };
}
export const layoutFor = (v) => v.type === 'fuel' ? fuelLayout(v) : (v.type === 'store' ? storeLayout(v) : v.type === 'souk' ? soukLayout(v) : v.type === 'barber' ? barberLayout(v) : stationLayout(v));
void STORE_LAYOUT;
