// Procedural Tunisian architecture. Each builder emits primitives (rendered as instanced meshes)
// plus circular colliders. Every layout keeps a clear plaza (r < 26) around its origin so
// mission checkpoints placed on the landmark are always reachable.
import { GOVERNORATES } from '../data/governorates.js';
import { PLACES, isLand } from '../data/geo.js';
import { distToRoad, ROAD_WIDTH } from '../data/roads.js';
import { obbOf, obbOverlap } from './worldQA.js';

// Facade styles (see facades.js): 0 white&blue, 1 cream, 2 sandstone, 3 white&green, 4 brick, 5 earth, 6 stone, 7 modern, 8 minaret, 9 hotel
const S = { WB: 0, CR: 1, SA: 2, WG: 3, BR: 4, EA: 5, ST: 6, MO: 7, MI: 8, HO: 9 };
// Each governorate's architectural identity: weighted facade styles, typical height, minaret type.
const IDENTITY = {
  tunis: { mix: [[S.WB, 0.4], [S.CR, 0.3], [S.MO, 0.3]], floors: [2, 5], minaret: 'hafsid' },
  ariana: { mix: [[S.WB, 0.35], [S.CR, 0.35], [S.MO, 0.3]], floors: [1, 4], minaret: 'hafsid' },
  benarous: { mix: [[S.CR, 0.45], [S.MO, 0.35], [S.WB, 0.2]], floors: [1, 4], minaret: 'hafsid' },
  manouba: { mix: [[S.CR, 0.5], [S.WB, 0.3], [S.MO, 0.2]], floors: [1, 3], minaret: 'hafsid' },
  nabeul: { mix: [[S.WB, 0.45], [S.CR, 0.4], [S.MO, 0.15]], floors: [1, 3], minaret: 'hafsid' },
  zaghouan: { mix: [[S.ST, 0.35], [S.WB, 0.35], [S.CR, 0.3]], floors: [1, 2], minaret: 'hafsid', tiles: 0.35 },
  bizerte: { mix: [[S.WB, 0.4], [S.CR, 0.4], [S.MO, 0.2]], floors: [1, 4], minaret: 'hafsid' },
  beja: { mix: [[S.ST, 0.45], [S.CR, 0.35], [S.WB, 0.2]], floors: [1, 3], minaret: 'hafsid', tiles: 0.4 },
  jendouba: { mix: [[S.ST, 0.5], [S.CR, 0.3], [S.WB, 0.2]], floors: [1, 2], minaret: 'hafsid', tiles: 0.55 },
  kef: { mix: [[S.ST, 0.45], [S.SA, 0.3], [S.CR, 0.25]], floors: [1, 3], minaret: 'hafsid', tiles: 0.3 },
  siliana: { mix: [[S.ST, 0.4], [S.CR, 0.4], [S.EA, 0.2]], floors: [1, 2], minaret: 'hafsid', tiles: 0.3 },
  sousse: { mix: [[S.CR, 0.45], [S.WB, 0.35], [S.SA, 0.1], [S.MO, 0.1]], floors: [1, 4], minaret: 'ribat' },
  monastir: { mix: [[S.WB, 0.45], [S.CR, 0.4], [S.MO, 0.15]], floors: [1, 3], minaret: 'ribat' },
  mahdia: { mix: [[S.WB, 0.5], [S.CR, 0.4], [S.SA, 0.1]], floors: [1, 3], minaret: 'ribat' },
  sfax: { mix: [[S.CR, 0.45], [S.SA, 0.3], [S.MO, 0.25]], floors: [1, 4], minaret: 'ribat' },
  kairouan: { mix: [[S.WG, 0.55], [S.CR, 0.3], [S.SA, 0.15]], floors: [1, 2], minaret: 'kairouan' },
  kasserine: { mix: [[S.CR, 0.5], [S.EA, 0.3], [S.MO, 0.2]], floors: [1, 2], minaret: 'plain' },
  sidibouzid: { mix: [[S.CR, 0.55], [S.EA, 0.25], [S.MO, 0.2]], floors: [1, 2], minaret: 'plain' },
  gafsa: { mix: [[S.CR, 0.4], [S.BR, 0.3], [S.EA, 0.3]], floors: [1, 2], minaret: 'brick' },
  tozeur: { mix: [[S.BR, 0.75], [S.EA, 0.25]], floors: [1, 2], minaret: 'brick' },
  kebili: { mix: [[S.BR, 0.45], [S.EA, 0.45], [S.CR, 0.1]], floors: [1, 2], minaret: 'brick' },
  gabes: { mix: [[S.WB, 0.3], [S.CR, 0.4], [S.EA, 0.3]], floors: [1, 2], minaret: 'plain' },
  medenine: { mix: [[S.WB, 0.6], [S.EA, 0.4]], floors: [1, 2], minaret: 'djerba', domes: 0.3 },
  tataouine: { mix: [[S.EA, 0.75], [S.CR, 0.25]], floors: [1, 2], minaret: 'djerba' },
};
const PASTEL = ['#ffffff', '#ffffff', '#ffffff', '#fbf8f2', '#f4efe6', '#e2f1e7', '#f6e3e3', '#f6efd5', '#e3eef6'];

const C = {
  W: '#f4f0e6', W2: '#e9e2d2', B: '#1d63b0', B2: '#2f86d6', S: '#d9bf8d', SD: '#c9a56b', O: '#c58a51', O2: '#a9673a',
  ST: '#c4b190', ST2: '#a8977a', G: '#3f7c45', G2: '#5d8f3c', GT: '#2c7a5b', AU: '#d9aa3f', DK: '#2b2622', R: '#e70013',
  T: '#b0613a', P: '#e2548a', WA: '#2b8fb8', SALT: '#efebe2', TR: '#6b4a2f', ROCK: '#8d7b63', RD: '#c46a3b',
};

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

class Builder {
  constructor(seed, gov) {
    this.prims = []; this.cols = []; this.blds = []; this.signs = []; this.r = rng(seed);
    this.gid = 0; this.cur = 0; // structure groups: everything a building / tree / lamp is made of
    this.gov = gov; this.id = IDENTITY[gov] || IDENTITY.tunis; this.biome = 'coast';
  }
  // Run fn inside one structure group (nested calls join the outer group)
  group(fn) {
    if (this.cur) return fn();
    this.cur = ++this.gid;
    try { return fn(); } finally { this.cur = 0; }
  }
  pick() {
    let roll = this.r();
    for (const [st, w] of this.id.mix) { if (roll < w) return st; roll -= w; }
    return this.id.mix[0][0];
  }
  floors(bonus = 0) { const [a, b] = this.floorRange || this.id.floors; return Math.max(1, Math.min(7, a + Math.floor(this.r() * (b - a + 1)) + bonus)); }
  // Real building: the facade shader draws doors, shops, windows and balconies at 3 m per floor.
  bld(x, z, w, d, floors, o = {}) {
    const style = o.style ?? this.pick();
    const h = floors * 3 + 0.6;
    const ry = o.ry || 0;
    const tint = o.tint || (style === S.WB || style === S.WG || style === S.MO ? PASTEL[Math.floor(this.r() * PASTEL.length)] : this.r() < 0.5 ? '#ffffff' : '#f3ece0');
    this.blds.push({ x, z, y: o.y || 0, w, d, h, ry, style, shop: !!o.shop, tint, grp: this.cur });
    if (o.col !== false) this.collide(x, z, w, d, ry, 'box');
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry);
    if (o.shop) {
      const sw = Math.min(w * 0.75, 4.6);
      this.signs.push({ x: x + fx * (d / 2 + 0.12), y: 3.15, z: z + fz * (d / 2 + 0.12), ry, w: sw, h: sw / 4, cell: Math.floor(this.r() * 16), grp: this.cur });
      if (this.r() < 0.6) this.p('box', x + fx * (d / 2 + 0.75), 2.55, z + fz * (d / 2 + 0.75), Math.min(w * 0.9, 6), 0.08, 1.5, ['#b0201f', '#1f5fae', '#2c7a55', '#c9852a'][Math.floor(this.r() * 4)], { ry, rx: 0.32, col: false });
    }
    if (o.noRoof) return h;
    // rooftop life: water tanks, satellite dishes, domes, tiled roofs, bougainvillea
    const t = this.r();
    if (t < 0.3) this.p('cyl', x + rx * w * 0.25, h, z + rz * w * 0.25, 1.0, 1.3, 1.0, '#f2f2f0', { col: false });
    else if (t < 0.55 && style !== S.EA) this.p('sphere', x - rx * w * 0.3 - fx * d * 0.2, h + 0.3, z - rz * w * 0.3 - fz * d * 0.2, 0.9, 0.9, 0.25, '#d9d9d9', { col: false, rx: -0.9 });
    if (o.dome || (this.id.domes && this.r() < this.id.domes)) this.p('dome', x, h - 0.1, z, Math.min(w, d) * 0.6, Math.min(w, d) * 0.4, Math.min(w, d) * 0.6, '#f7f5ef', { col: false });
    if (this.id.tiles && this.r() < this.id.tiles && floors <= 2) this.p('roof', x, h - 0.3, z, w + 0.6, 1.8, d + 0.6, '#b0532f', { ry, col: false });
    if ((o.flower ?? this.r() < 0.18) && style !== S.EA && style !== S.BR) this.p('sphere', x + fx * (d / 2 + 0.2) + rx * w * 0.35, Math.min(h - 2.2, 3.2), z + fz * (d / 2 + 0.2) + rz * w * 0.35, 2.4, 2.6, 0.55, this.r() < 0.6 ? C.P : '#c2306a', { col: false, ry });
    return h;
  }
  // base-anchored primitive. g: box|cyl|cone|dome|sphere|arch|vault
  p(g, x, y, z, sx, sy, sz, c, opt = {}) {
    this.prims.push({ g, x, y, z, sx, sy, sz, c, rx: opt.rx || 0, ry: opt.ry || 0, rz: opt.rz || 0, metal: !!opt.metal, glow: !!opt.glow, grp: this.cur });
    if (opt.col !== false && g !== 'disc' && (sx > 1.2 || sz > 1.2) && y < 2.5) this.collide(x, z, sx, sz, opt.ry || 0, g);
    return this;
  }
  collide(x, z, sx, sz, ry, g) {
    if (g === 'cyl' || g === 'cone' || g === 'dome' || g === 'sphere' || g === 'peak') {
      this.cols.push({ x, z, r: Math.max(sx, sz) * 0.5 * 0.9, grp: this.cur });
      return;
    }
    // buildings, walls, gates, arches: exact oriented footprint (no gaps at the corners)
    this.cols.push({ x, z, hw: sx / 2, hd: sz / 2, ry, box: true, r: Math.hypot(sx, sz) / 2, grp: this.cur });
  }
  // ---- composite helpers
  house(x, z, w, d, h, o = {}) {
    const floors = o.floors ?? Math.max(1, Math.round((h - 0.5) / 3));
    return this.bld(x, z, w, d, floors, o);
  }
  // Minarets by region: Hafsid square tower (Zitouna, Tunis), ribat-style, Kairouan tiers,
  // brick Jerid minarets, whitewashed Djerba minarets, plain village minarets.
  minaret(x, z, s, h, c = C.S, top = C.GT, kind) {
    kind = kind || this.id.minaret;
    if (kind === 'djerba' || c === C.W) {
      const H = this.bld(x, z, s, s, Math.max(2, Math.round(h / 3)), { style: S.WB, tint: '#ffffff', noRoof: true });
      this.p('cyl', x, H, z, s * 0.75, s * 0.9, s * 0.75, '#ffffff', { col: false });
      this.p('dome', x, H + s * 0.9, z, s * 0.75, s * 0.5, s * 0.75, '#ffffff', { col: false });
      this.p('sphere', x, H + s * 1.35, z, 0.3, 0.3, 0.3, C.AU, { col: false, metal: true });
      return;
    }
    if (kind === 'kairouan') {
      const f1 = Math.max(2, Math.round((h * 0.5) / 3)), f2 = Math.max(1, Math.round((h * 0.3) / 3));
      const h1 = this.bld(x, z, s, s, f1, { style: S.SA, noRoof: true, tint: '#ffffff' });
      const h2 = h1 + this.bld(x, z, s * 0.8, s * 0.8, f2, { style: S.SA, noRoof: true, col: false, y: h1, tint: '#ffffff' });
      this.p('box', x, h2, z, s * 0.55, s * 0.5, s * 0.55, C.S, { col: false });
      this.p('dome', x, h2 + s * 0.5, z, s * 0.5, s * 0.4, s * 0.5, C.S, { col: false });
      return;
    }
    const style = kind === 'brick' ? S.BR : kind === 'plain' ? S.CR : S.MI;
    const band = style === S.BR ? '#a9673a' : '#b78f55';
    const H = this.bld(x, z, s, s, Math.max(3, Math.round(h / 3)), { style, noRoof: true, tint: '#ffffff' });
    // gallery with crenellations, lantern and green-tiled pyramidal roof (Hafsid / Zitouna type)
    this.p('box', x, H, z, s * 1.22, 0.7, s * 1.22, band, { col: false });
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
      const off = (k - 1) * s * 0.4;
      const px = i < 2 ? off : (i === 2 ? 1 : -1) * s * 0.55, pz = i < 2 ? (i === 0 ? 1 : -1) * s * 0.55 : off;
      this.p('box', x + px, H + 0.7, z + pz, 0.5, 0.7, 0.5, band, { col: false });
    }
    const L = this.bld(x, z, s * 0.55, s * 0.55, 1, { style, noRoof: true, col: false, y: H + 0.7, tint: '#ffffff' });
    const top2 = H + 0.7 + L;
    this.p('roof', x, top2, z, s * 0.62, s * 0.55, s * 0.62, kind === 'ribat' ? C.S : top, { col: false });
    this.p('cyl', x, top2 + s * 0.55, z, 0.12, 1.4, 0.12, C.AU, { col: false, metal: true });
    [0.35, 0.28, 0.2].forEach((r, i) => this.p('sphere', x, top2 + s * 0.55 + 0.4 + i * 0.45, z, r * 1.6, r * 1.6, r * 1.6, C.AU, { col: false, metal: true }));
  }
  mosque(x, z, w, d, o = {}) {
    // prayer hall, green-tiled dome and a regional minaret
    const style = o.style ?? (this.id.minaret === 'brick' ? S.BR : this.id.minaret === 'djerba' ? S.WB : S.SA);
    const H = this.bld(x, z, w, d, 2, { style, ry: o.ry, noRoof: true, tint: '#ffffff' });
    const domeC = this.id.minaret === 'djerba' ? '#ffffff' : this.id.minaret === 'brick' ? '#c58a51' : '#2f7a55';
    this.p('box', x, H, z, Math.min(w, d) * 0.55, 0.6, Math.min(w, d) * 0.55, C.S, { col: false });
    this.p('dome', x, H + 0.6, z, Math.min(w, d) * 0.5, Math.min(w, d) * 0.42, Math.min(w, d) * 0.5, domeC, { col: false });
    const ry = o.ry || 0, rx = Math.cos(ry), rz = -Math.sin(ry);
    this.minaret(x + rx * (w / 2 + 2.6), z + rz * (w / 2 + 2.6), o.ms || 4, o.mh || 22, C.S, C.GT);
  }
  streetlight(x, z, ry) {
    this.p('cyl', x, 0, z, 0.22, 6.5, 0.22, '#3a3d42', { col: false });
    this.cols.push({ x, z, r: 0.35, grp: this.cur });
    const fx = Math.sin(ry), fz = Math.cos(ry);
    this.p('box', x + fx * 0.9, 6.3, z + fz * 0.9, 0.12, 0.12, 1.9, '#3a3d42', { ry, col: false });
    this.p('sphere', x + fx * 1.8, 5.9, z + fz * 1.8, 0.55, 0.45, 0.55, '#fff1c4', { col: false, glow: true });
  }
  parkedCar(x, z, ry) {
    const cols = ['#f2f2f2', '#d9d9d9', '#1c1c1c', '#9aa3ad', '#b0201f', '#e8c32a', '#2f5d8a', '#f2f2f2', '#6b6b6b'];
    const c = cols[Math.floor(this.r() * cols.length)];
    this.p('box', x, 0.3, z, 1.75, 0.8, 4.1, c, { ry, col: false });
    this.p('box', x, 1.1, z, 1.55, 0.6, 2.1, '#2b3540', { ry, col: false });
    [-1, 1].forEach((a) => [-1, 1].forEach((b2) => this.p('cyl', x + Math.cos(ry) * a * 0.8 + Math.sin(ry) * b2 * 1.3, 0, z - Math.sin(ry) * a * 0.8 + Math.cos(ry) * b2 * 1.3, 0.62, 0.62, 0.62, '#151515', { col: false })));
    this.cols.push({ x, z, hw: 0.95, hd: 2.15, ry, box: true, r: 2.4, grp: this.cur });
  }
  cafe(x, z, ry) {
    // terrace: tables, chairs, parasols
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const ox = (i - 1.5) * 3.2, oz = j * 3.2;
      const px = x + rx * ox + fx * oz, pz = z + rz * ox + fz * oz;
      this.p('cyl', px, 0, pz, 0.9, 0.75, 0.9, '#e9e5dc', { col: false });
      this.p('box', px + rx * 0.9, 0, pz + rz * 0.9, 0.45, 0.85, 0.45, '#c9302c', { col: false }).p('box', px - rx * 0.9, 0, pz - rz * 0.9, 0.45, 0.85, 0.45, '#c9302c', { col: false });
      if (j === 0) { this.p('cyl', px, 0, pz, 0.07, 2.4, 0.07, '#dddddd', { col: false }); this.p('cone', px, 2.3, pz, 2.6, 0.6, 2.6, i % 2 ? '#ffffff' : '#c9302c', { col: false }); }
    }
    this.cols.push({ x: x + fx * 1.6, z: z + fz * 1.6, hw: 7, hd: 3.6, ry, box: true, r: 8, grp: this.cur });
  }
  stall(x, z, ry) {
    // souk stall: counter, coloured canopy, goods (spices, pottery, carpets)
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry);
    const canopy = ['#b0201f', '#2c7a55', '#1f5fae', '#c9852a', '#7a2f5a'][Math.floor(this.r() * 5)];
    this.p('box', x, 0, z, 2.8, 0.9, 1.4, '#7a5a3a', { ry });
    this.p('box', x, 2.6, z, 3.2, 0.1, 2.2, canopy, { ry, rx: -0.15, col: false });
    [-1.4, 1.4].forEach((o) => this.p('cyl', x + rx * o, 0, z + rz * o, 0.08, 2.6, 0.08, '#5a4630', { col: false }));
    const goods = ['#d9532b', '#e8b33a', '#8a3a1a', '#3b8a3a', '#c94040', '#e0c070'];
    for (let i = 0; i < 4; i++) this.p('cone', x + rx * (i - 1.5) * 0.65, 0.9, z + rz * (i - 1.5) * 0.65, 0.5, 0.35, 0.5, goods[Math.floor(this.r() * goods.length)], { col: false });
    if (this.r() < 0.5) this.p('box', x - fx * 0.75, 0.9, z - fz * 0.75, 2.2, 1.6, 0.06, ['#9b1c1c', '#6b2c5a', '#a0522d'][Math.floor(this.r() * 3)], { ry, col: false });
    else for (let i = 0; i < 3; i++) this.p('cyl', x + rx * (i - 1) * 0.8 + fx * 0.9, 0, z + rz * (i - 1) * 0.8 + fz * 0.9, 0.5, 0.8, 0.5, '#b5703f', { col: false });
  }
  palm(x, z, h = 9) {
    const lean = (this.r() - 0.5) * 0.2;
    this.p('cyl', x, 0, z, 0.55, h, 0.55, C.TR, { rz: lean, col: false });
    this.cols.push({ x, z, r: 0.7, grp: this.cur });
    const tx = x - Math.sin(lean) * h, ty = Math.cos(lean) * h;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + this.r();
      this.p('cone', tx + Math.cos(a) * 1.4, ty - 0.6, z + Math.sin(a) * 1.4, 0.9, 4.2, 0.35, C.G, { ry: Math.PI - a, rz: 1.2, col: false });
    }
  }
  olive(x, z, s = 1) {
    this.p('cyl', x, 0, z, 0.45 * s, 1.8 * s, 0.45 * s, C.TR, { col: false });
    this.cols.push({ x, z, r: 0.6 * s, grp: this.cur });
    this.p('sphere', x, 1.5 * s, z, 3.2 * s, 2.4 * s, 3.2 * s, '#6f8a4e', { col: false });
  }
  tower(x, z, r, h, c = C.S) {
    this.p('cyl', x, 0, z, r * 2, h, r * 2, c);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.p('box', x + Math.cos(a) * r * 0.85, h, z + Math.sin(a) * r * 0.85, 0.8, 0.9, 0.8, c, { col: false });
    }
  }
  wall(x1, z1, x2, z2, h, t, c = C.S, cren = true) {
    const L = Math.hypot(x2 - x1, z2 - z1), ry = Math.atan2(-(z2 - z1), x2 - x1);
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    this.p('box', mx, 0, mz, L, h, t, c, { ry });
    if (cren) {
      const n = Math.floor(L / 2.2);
      for (let i = 0; i < n; i++) {
        const tt = (i + 0.5) / n;
        this.p('box', x1 + (x2 - x1) * tt, h, z1 + (z2 - z1) * tt, 1.0, 0.8, t, c, { ry, col: false });
      }
    }
  }
  fort(cx, cz, w, d, h, c = C.S, gateSide = 1) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    this.wall(x0, z0, x1, z0, h, 1.6, c);
    this.wall(x1, z0, x1, z1, h, 1.6, c);
    this.wall(x0, z1, x0, z0, h, 1.6, c);
    // gate side split
    const g = gateSide;
    this.wall(x0, z1, cx - 3, z1, h, 1.6, c);
    this.wall(cx + 3, z1, x1, z1, h, 1.6, c);
    this.p('arch', cx, 0, z1, 6, h + 1.5, 2.2, c, { col: false });
    [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z]) => this.tower(x, z, 2.2, h + 2, c));
    return g;
  }
  column(x, z, h, r = 0.55, c = C.ST) {
    this.p('box', x, 0, z, r * 2.6, 0.5, r * 2.6, c);
    this.p('cyl', x, 0.5, z, r * 2, h, r * 2, c, { col: false });
    this.p('box', x, h + 0.5, z, r * 2.6, 0.5, r * 2.6, c, { col: false });
  }
  ring(cx, cz, rx, rz, n, fn) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      fn(cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, a, i);
    }
  }
}

['bld', 'house', 'minaret', 'mosque', 'streetlight', 'parkedCar', 'cafe', 'stall', 'palm', 'olive', 'tower', 'wall', 'column'].forEach((m) => {
  const f = Builder.prototype[m];
  Builder.prototype[m] = function grouped(...args) { return this.group(() => f.apply(this, args)); };
});


// ---- Urban fabric: attached buildings on a street grid around the plaza, facing their street.
function fabric(b, o = {}) {
  const prevRange = b.floorRange;
  if (o.floors) b.floorRange = o.floors;
  const R = o.R || 85, cell = o.cell || 12, inner = o.inner || 34;
  const main = o.mainW ?? 5.5, side = o.sideW ?? 4;
  const xs = o.xs || [[0, main], [-36, side], [36, side]];
  const zs = o.zs || [[-30, side], [30, side], [-66, side], [66, side]];
  const reserved = o.reserved || [];
  const n = Math.ceil(R / cell);
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    let x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    if (o.jitter) { x += (b.r() - 0.5) * o.jitter; z += (b.r() - 0.5) * o.jitter; }
    const d = Math.hypot(x, z);
    const edge = R * (0.78 + 0.22 * Math.sin(Math.atan2(z, x) * 3 + R) * 0.5 + b.r() * 0.18);
    if (d < inner + cell * 0.3 || d > edge) continue;
    if (xs.some(([sx, w]) => Math.abs(x - sx) < w + cell * 0.42)) continue;
    if (zs.some(([sz, w]) => Math.abs(z - sz) < w + cell * 0.42)) continue;
    if (reserved.some(([rx, rz, rw, rd]) => Math.abs(x - rx) < rw / 2 + cell / 2 && Math.abs(z - rz) < rd / 2 + cell / 2)) continue;
    // face the nearest street (or the plaza)
    let best = Infinity, ry = 0, onMain = false;
    xs.forEach(([sx], k) => { const dd = Math.abs(x - sx); if (dd < best) { best = dd; ry = sx > x ? Math.PI / 2 : -Math.PI / 2; onMain = k === 0; } });
    zs.forEach(([sz]) => { const dd = Math.abs(z - sz); if (dd < best) { best = dd; ry = sz > z ? 0 : Math.PI; onMain = false; } });
    if (d - inner < best) { best = d - inner; ry = Math.atan2(-x, -z); onMain = true; }
    const fronting = best < cell * 1.1;
    const shop = fronting && (onMain ? b.r() < 0.85 : b.r() < 0.3) && !o.noShops;
    const bonus = (onMain ? 1 : 0) + (o.hill ? Math.floor((d - inner) / o.hill) : 0);
    const W = cell - (o.gap ?? 0.5);
    if (b.r() < 0.4 && W > 8) {
      // split the lot into two narrower houses of different heights
      const ax = Math.cos(ry), az = -Math.sin(ry);
      [-1, 1].forEach((sg) => b.bld(x + ax * sg * W / 4, z + az * sg * W / 4, W / 2 - 0.2, W, b.floors(bonus), { ry, shop: shop && b.r() < 0.7, style: o.style?.(b) }));
    } else b.bld(x, z, W, W, b.floors(bonus), { ry, shop, style: o.style?.(b), dome: o.domes && b.r() < o.domes, flower: o.flowers ? b.r() < o.flowers : undefined });
  }
  // street life on the main street: lights, parked cars, trees
  if (!o.noStreetLife) {
    for (let z = inner + 4; z < R * 0.9; z += 16) [-1, 1].forEach((sd) => {
      [z, -z].forEach((zz) => {
        if (zs.some(([sz, w]) => Math.abs(zz - sz) < w + 2)) return;
        b.streetlight(sd * (main + 0.6), zz + sd * 4, sd > 0 ? -Math.PI / 2 : Math.PI / 2);
        if (b.r() < 0.55 && main >= 5) b.parkedCar(sd * (main - 1.4), zz + 8, 0);
      });
    });
  }
  b.floorRange = prevRange;
}

// ----------------------------------------------------------------- builders
const B = {

  sidibou(b) {
    // whitewashed hillside village with blue doors, shutters and grilles, bougainvillea and domes
    const st = () => S.WB;
    fabric(b, { R: 95, cell: 9, inner: 32, jitter: 2.5, hill: 60, mainW: 3.5, sideW: 2.5, xs: [[0, 3.5]], zs: [[-50, 2.5], [50, 2.5]], style: st, domes: 0.12, flowers: 0.45, noStreetLife: true, floors: [1, 2] });
    b.minaret(-24, -40, 3, 15, C.W, C.W, 'djerba');
    b.cafe(14, -28, Math.PI);
    for (let i = 0; i < 6; i++) b.palm(-28 + i * 11, 30, 9 + b.r() * 3);
    for (let z = 34; z < 90; z += 14) [-1, 1].forEach((sd) => b.streetlight(sd * 4.2, z, sd > 0 ? -Math.PI / 2 : Math.PI / 2));
  },

  medina(b, o = {}) {
    // dense medina: narrow lanes, a covered souk along the main lane, a great mosque with a Hafsid minaret
    const mx = o.mosqueX ?? 18, mz = o.mosqueZ ?? -52;
    fabric(b, { R: 110, cell: 9, inner: 32, jitter: 1.5, mainW: 3, sideW: 2.2, gap: 0.3, xs: [[0, 3], [-40, 2.2], [40, 2.2]], zs: [[-34, 2.2], [36, 2.2], [-78, 2.2]], reserved: [[mx, mz, 30, 26]], noStreetLife: true, floors: [1, 3] });
    b.mosque(mx, mz, 26, 20, { ms: 5, mh: 30, ry: Math.PI });
    for (let z = 36; z < 95; z += 4.2) { b.stall(-1.9, z, Math.PI / 2); b.stall(1.9, -z, -Math.PI / 2); }
    // Bab el Bhar style gate on the plaza edge
    b.p('arch', 0, 0, 30, 9, 10, 3, C.S, { col: false });
    b.p('box', -6, 0, 30, 3.5, 10, 3, C.S).p('box', 6, 0, 30, 3.5, 10, 3, C.S);
    b.cafe(-20, -24, Math.atan2(20, 24));
    for (let i = 0; i < 5; i++) b.streetlight(-24 + i * 12, 29, Math.PI);
  },
  carthage(b) {
    // Antonine Baths: columns, arches, broken walls, by the sea
    for (let i = 0; i < 12; i++) b.column(-30 + i * 5.2, -34, 6 + (i % 3 === 0 ? 4 : b.r() * 3));
    for (let i = 0; i < 6; i++) b.p('arch', -24 + i * 9, 0, -46, 8, 9 + b.r() * 3, 3, C.ST);
    for (let i = 0; i < 10; i++) b.p('box', -40 + b.r() * 80, 0, -56 - b.r() * 30, 3 + b.r() * 6, 1 + b.r() * 4, 1.5 + b.r() * 2, C.ST2);
    b.column(36, -28, 10, 0.8); b.column(41, -28, 12, 0.8); b.column(46, -28, 8, 0.8);
    // Byrsa hill cathedral silhouette
    b.p('box', -60, 0, 20, 18, 14, 26, C.ST).p('dome', -60, 14, 20, 12, 9, 12, C.ST, { col: false });
    b.minaret(-53, 33, 3, 20, C.ST, C.ST);
  },
  bardo(b) {
    b.p('box', 0, 0, -40, 46, 12, 22, C.W);
    for (let i = 0; i < 8; i++) b.p('arch', -18 + i * 5.2, 0, -28.8, 4, 7, 0.6, C.B, { col: false });
    b.p('roof', 0, 12, -40, 48, 4, 24, C.GT, { col: false });
    b.p('dome', -15, 12, -40, 8, 6, 8, C.GT, { col: false }).p('dome', 15, 12, -40, 8, 6, 8, C.GT, { col: false });
    for (let i = 0; i < 6; i++) b.palm(-30 + i * 12, -27, 10);
  },

  avenue(b) {
    // Avenue Habib Bourguiba: colonial facades, ficus trees, cafes and the clock tower
    b.p('box', 0, 0, -32, 3, 3, 3, C.ST).p('box', 0, 3, -32, 2.2, 14, 2.2, C.ST2).p('box', 0, 17, -32, 3, 3, 3, C.ST);
    b.p('cyl', 0, 18.5, -30.5, 1.8, 1.8, 0.2, '#f6f2e4', { rx: Math.PI / 2, col: false, glow: true });
    for (let i = -6; i <= 6; i++) {
      const st = b.r() < 0.5 ? S.CR : S.MO;
      b.bld(i * 12, -60, 11.5, 12, 4 + Math.floor(b.r() * 3), { style: st, shop: true, tint: b.r() < 0.5 ? '#ffffff' : '#f6efe2' });
      b.bld(i * 12, 60, 11.5, 12, 4 + Math.floor(b.r() * 3), { style: b.r() < 0.5 ? S.CR : S.MO, shop: true, ry: Math.PI });
      b.olive(i * 12 + 6, -42, 1.7); b.olive(i * 12 + 6, 42, 1.7);
      b.streetlight(i * 12, -46, 0); b.streetlight(i * 12, 46, Math.PI);
      if (b.r() < 0.6) b.parkedCar(i * 12 + 2, -50, Math.PI / 2);
    }
    b.cafe(-30, -38, 0); b.cafe(30, 38, Math.PI);
    b.bld(40, -32, 14, 10, 5, { style: S.CR, tint: '#f3ead8' });
  },
  amphitheatre(b) {
    // El Jem: elliptical arcades on three tiers, offset north of the plaza
    const cx = 0, cz = -85, ax = 52, az = 42, n = 48;
    for (let lvl = 0; lvl < 3; lvl++) {
      const y = lvl * 8.5;
      b.ring(cx, cz, ax, az, n, (x, z, a) => {
        const ry = -a + Math.PI / 2;
        b.p('arch', x, y, z, 6.6, 8.5, 3, lvl === 2 && Math.sin(a * 3) > 0.6 ? C.ST2 : C.ST, { ry, col: lvl === 0 });
      });
    }
    b.ring(cx, cz, ax, az, n, (x, z, a) => b.p('box', x, 25.5, z, 6.6, 2.5, 3, C.ST, { ry: -a + Math.PI / 2, col: false }));
    // the breach on the west side (stones on the ground)
    for (let i = 0; i < 12; i++) b.p('box', -ax - 6 - b.r() * 10, 0, cz + (b.r() - 0.5) * 20, 2 + b.r() * 2, 1 + b.r(), 2 + b.r() * 2, C.ST2);
    // arena floor + seating
    b.p('disc', cx, 0.05, cz, ax * 1.4, 0.1, az * 1.4, C.SD, { col: false });
    for (let t = 0; t < 4; t++) {
      b.ring(cx, cz, ax - 5 - t * 6, az - 5 - t * 6, 40 - t * 4, (x, z, a) => b.p('box', x, 0, z, 7.5, 22 - t * 5, 6, t % 2 ? C.ST2 : C.ST, { ry: -a + Math.PI / 2, col: false }));
    }
  },
  ribat(b, o = {}) {
    const cx = o.x ?? 0, cz = o.z ?? -52;
    b.fort(cx, cz, 36, 36, 9, C.S);
    b.tower(cx + 14, cz - 14, 3.6, 26, C.S);
    b.p('box', cx, 0, cz, 22, 5, 22, C.SD, { col: false });
  },
  mausoleum(b) {
    b.p('box', 0, 0, -50, 22, 12, 22, C.W);
    b.p('box', 0, 12, -50, 14, 4, 14, C.W, { col: false });
    b.p('dome', 0, 16, -50, 13, 12, 13, C.AU, { col: false, metal: true });
    b.p('dome', -8, 12, -50, 5, 4, 5, '#3a9a6a', { col: false }).p('dome', 8, 12, -50, 5, 4, 5, '#3a9a6a', { col: false });
    b.minaret(-16, -36, 3, 26, C.W, C.AU); b.minaret(16, -36, 3, 26, C.W, C.AU);
    for (let i = -3; i <= 3; i++) b.palm(i * 6, -28, 8);
  },
  greatMosque(b) {
    // Kairouan: fortress-like courtyard and 3-tier square minaret
    const cz = -62;
    b.wall(-40, cz - 30, 40, cz - 30, 9, 2.4, C.S, false);
    b.wall(40, cz - 30, 40, cz + 30, 9, 2.4, C.S, false);
    b.wall(-40, cz + 30, -40, cz - 30, 9, 2.4, C.S, false);
    b.wall(-40, cz + 30, -6, cz + 30, 9, 2.4, C.S, false);
    b.wall(6, cz + 30, 40, cz + 30, 9, 2.4, C.S, false);
    for (let i = 0; i < 10; i++) b.p('box', -40 + i * 8.8, 0, cz + 30, 2.6, 6, 3.6, C.SD, { col: false });
    // minaret on the north wall
    b.p('box', 0, 0, cz + 22, 11, 14, 11, C.S).p('box', 0, 14, cz + 22, 9, 7, 9, C.S, { col: false }).p('box', 0, 21, cz + 22, 6, 5, 6, C.S, { col: false });
    b.p('dome', 0, 26, cz + 22, 5.5, 4, 5.5, C.S, { col: false });
    // prayer hall + ribbed domes
    b.p('box', 0, 0, cz - 20, 76, 8, 18, C.S);
    b.p('dome', 0, 8, cz - 20, 9, 7, 9, C.S, { col: false }).p('dome', 0, 8, cz - 10, 7, 5, 7, C.S, { col: false });
    b.p('disc', 0, 0.06, cz + 5, 60, 0.1, 30, C.W2, { col: false });
  },
  basins(b) {
    b.p('cyl', -10, 0, -60, 64, 2.2, 64, C.SD); b.p('disc', -10, 2.25, -60, 60, 0.1, 60, C.WA, { col: false });
    b.p('cyl', 32, 0, -38, 20, 2.2, 20, C.SD); b.p('disc', 32, 2.25, -38, 18, 0.1, 18, C.WA, { col: false });
    b.p('box', -10, 2.2, -60, 5, 4, 5, C.S, { col: false });
  },

  walledMedina(b, o = {}) {
    // Sousse / Sfax / Mahdia: crenellated ramparts and a great gate, packed with medina houses
    const cz = -78, w = 130, d = 96;
    b.wall(-w / 2, cz - d / 2, w / 2, cz - d / 2, 11, 2.5, C.S);
    b.wall(w / 2, cz - d / 2, w / 2, cz + d / 2, 11, 2.5, C.S);
    b.wall(-w / 2, cz + d / 2, -w / 2, cz - d / 2, 11, 2.5, C.S);
    b.wall(-w / 2, cz + d / 2, -7, cz + d / 2, 11, 2.5, C.S);
    b.wall(7, cz + d / 2, w / 2, cz + d / 2, 11, 2.5, C.S);
    b.p('box', -9, 0, cz + d / 2, 6, 15, 5, C.S).p('box', 9, 0, cz + d / 2, 6, 15, 5, C.S);
    b.p('arch', 0, 0, cz + d / 2, 12, 15, 5, C.S, { col: false });
    for (let i = 0; i < 6; i++) b.tower(-w / 2 + (i / 5) * w, cz - d / 2, 3, 14, C.S);
    for (let x = -w / 2 + 7; x < w / 2 - 6; x += 9) for (let z = cz - d / 2 + 7; z < cz + d / 2 - 6; z += 9) {
      if (Math.abs(x) < 4.5 || Math.abs(z - (cz + 4)) < 2.8) continue;
      if (Math.abs(x - (o.minX ?? 20)) < 14 && Math.abs(z - (cz - 10)) < 12) continue;
      b.bld(x + (b.r() - 0.5), z + (b.r() - 0.5), 8.6, 8.6, b.floors(), { ry: x > 0 ? -Math.PI / 2 : Math.PI / 2, shop: Math.abs(x) < 14 && b.r() < 0.7 });
    }
    b.mosque(o.minX ?? 20, cz - 10, 20, 16, { ms: 4.5, mh: 24 });
    for (let z = cz + 10; z < cz + d / 2 - 6; z += 4.2) b.stall(-2, z, Math.PI / 2);
    // modern town outside the walls
    fabric(b, { R: 95, inner: 34, reserved: [[0, cz, w + 14, d + 14]] });
  },
  kasbah(b, o = {}) {
    const cx = o.x ?? 0, cz = o.z ?? -55;
    b.p('dome', cx, 0, cz, 70, 16, 60, o.hill || '#9d8a66', { col: false });
    b.cols.push({ x: cx, z: cz, r: 30 });
    const y = 10.5;
    b.ring(cx, cz, 22, 18, 26, (x, z, a) => b.p('box', x, y, z, 5.5, 7, 2, C.S, { ry: -a + Math.PI / 2, col: false }));
    b.ring(cx, cz, 22, 18, 6, (x, z) => b.p('cyl', x, y, z, 6, 10, 6, C.S, { col: false }));
    b.p('box', cx, y + 3, cz, 12, 10, 10, C.S, { col: false });
    if (o.flag !== false) {
      b.p('cyl', cx, y + 10, cz, 0.25, 9, 0.25, '#ddd', { col: false });
      b.p('box', cx + 2, y + 16.5, cz, 4, 2.6, 0.08, C.R, { col: false });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.PI + b.r() * Math.PI, rr = 40 + b.r() * 14;
      b.house(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr * 0.8, 5, 5, 4 + b.r() * 3, { ry: b.r() * 6 });
    }
  },
  temple(b, o = {}) {
    // Roman temple / Capitol: podium, steps, columns and a pediment
    const cx = o.x ?? 0, cz = o.z ?? -48;
    b.p('box', cx, 0, cz, 16, 3, 24, C.ST);
    b.p('box', cx, 3, cz - 4, 13, 12, 13, C.ST, { col: false });
    for (let i = 0; i < 4; i++) b.column(cx - 6 + i * 4, cz + 7, 9.5, 0.65);
    for (let i = 0; i < 2; i++) b.column(cx - 6 + i * 12, cz + 3, 9.5, 0.65);
    b.p('box', cx, 13, cz + 1, 15, 1.4, 20, C.ST, { col: false });
    b.p('roof', cx, 14.4, cz + 1, 15, 3.5, 20, C.ST, { col: false });
    if (!o.solo) {
      // theatre + scattered ruins
      b.ring(cx + 45, cz - 10, 20, 20, 18, (x, z, a) => { if (Math.cos(a) < 0.3) b.p('box', x, 0, z, 6, 3 + (1 - Math.cos(a)) * 1.8, 2.5, C.ST2, { ry: -a + Math.PI / 2 }); });
      for (let i = 0; i < 14; i++) b.p('box', cx - 50 + b.r() * 100, 0, cz - 20 - b.r() * 40, 2 + b.r() * 5, 0.8 + b.r() * 3, 2 + b.r() * 3, C.ST2);
      b.p('arch', cx - 36, 0, cz + 10, 9, 11, 3, C.ST);
    }
  },
  threeTemples(b) {
    [-20, 0, 20].forEach((x) => B.temple(b, { x, z: -52, solo: true }));
    b.p('arch', 0, 0, -32, 10, 12, 3, C.ST);
    for (let i = 0; i < 10; i++) b.p('box', -50 + b.r() * 100, 0, -80 - b.r() * 20, 3 + b.r() * 5, 1 + b.r() * 2, 2, C.ST2);
  },
  arch(b) {
    b.p('box', -6, 0, -40, 4, 12, 4, C.ST).p('box', 6, 0, -40, 4, 12, 4, C.ST);
    b.p('arch', 0, 0, -40, 8, 12, 4, C.ST, { col: false });
    b.p('box', 0, 12, -40, 16, 3, 4.4, C.ST, { col: false });
    for (let i = 0; i < 16; i++) b.p('box', -50 + b.r() * 100, 0, -55 - b.r() * 40, 2 + b.r() * 4, 0.8 + b.r() * 4, 2 + b.r() * 2, C.ST2);
    B.town(b, { count: 6, ring: 60 });
  },
  waterTemple(b) {
    const cz = -50;
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      const x = Math.cos(a) * 24, z = cz + Math.sin(a) * 18;
      if (i % 2 === 0) b.p('arch', x, 0, z, 4.5, 7, 1.6, C.ST, { ry: -a + Math.PI / 2 });
      else b.column(x, z, 6, 0.5);
    }
    b.p('box', 0, 0, cz - 20, 10, 9, 8, C.ST).p('arch', 0, 0, cz - 15.6, 5, 7, 1, C.DK, { col: false });
    b.p('disc', 0, 0.08, cz + 2, 26, 0.1, 10, C.WA, { col: false });
    B.mountain(b, { x: -40, z: -130, r: 70, h: 70 });
  },
  mountain(b, o = {}) {
    const r = o.r ?? 90, h = o.h ?? 90, x = o.x ?? 0, z = o.z ?? -(r * 1.4 + 50);
    const green = b.biome === 'north' || b.biome === 'coast';
    if (!o.c && green) { o.c = '#5f7a45'; o.c2 = '#4f6a3a'; }
    b.p('peak', x, 0, z, r * 2.2, h * 0.75, r * 1.9, o.c || C.ROCK, { col: false, ry: b.r() });
    b.p('peak', x + r * 0.6, 0, z + r * 0.3, r * 1.5, h * 0.45, r * 1.3, o.c2 || '#7d6d55', { col: false });
    b.p('peak', x - r * 0.7, 0, z + r * 0.2, r * 1.3, h * 0.35, r * 1.1, o.c2 || '#7d6d55', { col: false });
    if (o.snow) b.p('cone', x, h * 0.78, z, r * 0.44, h * 0.22, r * 0.4, '#f1eee8', { col: false });
    b.cols.push({ x, z, r: r * 0.9 }, { x: x + r * 0.5, z: z + r * 0.3, r: r * 0.55 }, { x: x - r * 0.6, z: z + r * 0.2, r: r * 0.45 });
    for (let i = 0; i < (b.biome === 'north' ? 40 : 12); i++) {
      const a = b.r() * Math.PI * 2;
      const rr = r * (1.0 + b.r() * 0.35);
      if (b.biome === 'north' && i % 2) b.p('cone', x + Math.cos(a) * rr, 0, z + Math.sin(a) * rr, 3.2, 9 + b.r() * 4, 3.2, '#2f5a33', { col: false });
      else b.olive(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 1.2);
    }
  },
  twinPeaks(b) {
    B.mountain(b, { x: -30, z: -110, r: 55, h: 85 });
    B.mountain(b, { x: 45, z: -100, r: 45, h: 70 });
  },
  mesa(b) {
    const z = -110;
    b.p('cyl', 0, 0, z, 150, 46, 90, '#9a7f5c', { col: false });
    b.p('cyl', 0, 46, z, 140, 2, 82, '#7c8a4c', { col: false });
    b.cols.push({ x: -40, z, r: 45 }, { x: 0, z, r: 45 }, { x: 40, z, r: 45 });
    for (let i = 0; i < 8; i++) b.p('box', -60 + i * 16, 0, z + 40, 8, 4 + b.r() * 8, 6, '#8a7152');
  },

  oasis(b, o = {}) {
    for (let i = 0; i < (o.palms || 70); i++) {
      const a = b.r() * Math.PI * 2, rr = 34 + b.r() * 100;
      b.palm(Math.cos(a) * rr, Math.sin(a) * rr, 8 + b.r() * 6);
    }
    // irrigation channel + garden plots under the palms
    b.p('disc', 40, 0.06, 0, 22, 0.1, 14, C.WA, { col: false });
    b.p('box', 0, 0.03, 60, 4, 0.1, 120, '#3f8fb0', { col: false, ry: 0.4 });
    fabric(b, { R: 70, inner: 34, cell: 10, style: o.wall === C.W ? () => S.WB : undefined, noStreetLife: false });
    if (o.minaret !== false) b.minaret(-24, -30, 3.2, 16, C.O, C.O2);
  },

  brickTown(b) {
    // Tozeur's Ouled el Hadef: brick facades with raised geometric patterns, narrow covered lanes
    fabric(b, { R: 90, cell: 9, inner: 32, jitter: 1, mainW: 3, sideW: 2.2, xs: [[0, 3]], zs: [[-40, 2.2], [40, 2.2]], style: () => S.BR, noStreetLife: true, floors: [1, 2] });
    b.minaret(-26, -40, 3.4, 18, C.O, C.O2, 'brick');
    for (let i = 0; i < 40; i++) { const a = b.r() * Math.PI * 2, rr = 95 + b.r() * 60; b.palm(Math.cos(a) * rr, Math.sin(a) * rr, 9 + b.r() * 5); }
  },
  saltLake(b) {
    b.p('disc', 0, 0.04, -40, 520, 0.1, 260, C.SALT, { col: false });
    b.p('disc', 60, 0.06, -60, 110, 0.1, 50, '#d9a2a8', { col: false });
    for (let i = 0; i < 10; i++) b.p('box', -200 + i * 40, 0, 55, 1.2, 1.2 + b.r(), 1.2, C.W);
  },

  dunes(b, o = {}) {
    // orange Saharan dunes with a desert camp of white tents in rows, like Douz / Ksar Ghilane
    for (let i = 0; i < (o.n || 24) * 1.4; i++) {
      const a = b.r() * Math.PI * 2, rr = 60 + b.r() * 240;
      const s2 = 18 + b.r() * 34;
      if (rr < 90) continue;
      b.p('dome', Math.cos(a) * rr, -1.5, Math.sin(a) * rr, s2 * 3.2, s2 * 0.24, s2 * 0.9, b.r() < 0.5 ? '#df9d5c' : '#e8b072', { col: false, ry: b.r() * 0.6 });
    }
    // tent camp
    const cz = -62;
    for (let i = 0; i < 12; i++) {
      [-1, 1].forEach((sd) => {
        const x = -33 + i * 6;
        b.p('box', x, 0, cz + sd * 14, 4.2, 1.6, 5.5, '#efe7d6', { col: false });
        b.p('vault', x, 1.6, cz + sd * 14, 4.2, 1.6, 5.5, '#f3ecdc', { col: false, ry: Math.PI / 2 });
        b.cols.push({ x, z: cz + sd * 14, r: 2.6 });
      });
    }
    b.p('box', 0, 0, cz, 16, 3, 8, '#e6dcc6').p('roof', 0, 3, cz, 17, 2.4, 9, '#b9472e', { col: false });
    for (let i = 0; i < 8; i++) b.p('sphere', -28 + i * 8, 2.2, cz, 0.3, 0.3, 0.3, '#ffd38a', { col: false, glow: true });
    // camel caravan + Bedouin tents
    for (let i = 0; i < 5; i++) {
      const x = -30 + i * 6, z = 34;
      b.p('box', x, 1.6, z, 1.1, 1.2, 2.6, '#a27a4f', { col: false }).p('sphere', x, 2.8, z, 0.9, 1.0, 1.4, '#a27a4f', { col: false });
      b.p('cyl', x, 0, z - 1, 0.25, 1.7, 0.25, '#8a6a43', { col: false }).p('cyl', x, 0, z + 1, 0.25, 1.7, 0.25, '#8a6a43', { col: false });
      b.p('box', x, 2.4, z + 1.6, 0.4, 1.2, 0.4, '#a27a4f', { col: false, rx: 0.5 }).p('box', x, 3.3, z + 2.0, 0.5, 0.5, 0.9, '#a27a4f', { col: false });
    }
    [-50, -36].forEach((x) => b.p('roof', x, 0, 40, 9, 4.5, 8, '#3d2f26'));
    if (o.oasis) B.oasis(b, { palms: 25, minaret: false });
  },
  ksar(b) {
    // stacked vaulted ghorfas around a courtyard
    const cz = -50;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < 9; i++) {
        for (let lvl = 0; lvl < (3 + (i % 3 === 0 ? 1 : 0)); lvl++) {
          const t = -16 + i * 4;
          const x = side === 0 ? t : side === 1 ? 20 : side === 2 ? -t : -20;
          const z = cz + (side === 0 ? -20 : side === 1 ? t : side === 2 ? 20 : -t);
          const ry = side % 2 === 0 ? 0 : Math.PI / 2;
          if (side === 2 && Math.abs(t) < 3 && lvl === 0) continue;
          b.p('box', x, lvl * 3.2, z, 4, 2.4, 6, '#d2b689', { ry, col: lvl === 0 });
          b.p('vault', x, lvl * 3.2 + 2.4, z, 4, 0.9, 6, '#d2b689', { ry, col: false });
          b.p('box', x + (side === 1 ? -3.05 : side === 3 ? 3.05 : 0), lvl * 3.2 + 0.4, z + (side === 0 ? 3.05 : side === 2 ? -3.05 : 0), 1, 1.4, 0.1, '#4a3826', { ry, col: false });
        }
      }
    }
  },
  troglodyte(b) {
    [[0, -45], [-45, -20], [40, -30], [-20, 45], [35, 35]].forEach(([x, z]) => {
      b.ring(x, z, 9, 9, 14, (px, pz, a) => b.p('box', px, 0, pz, 4.2, 2 + b.r() * 0.8, 1.6, '#cfae7e', { ry: -a + Math.PI / 2 }));
      b.p('disc', x, 0.05, z, 15, 0.1, 15, '#6b543a', { col: false });
      b.p('arch', x, -0.4, z - 7.2, 2, 2.4, 0.4, C.W, { col: false });
    });
    B.mountain(b, { x: 20, z: -140, r: 70, h: 40, c: '#b08f62', c2: '#9b7d55' });
  },
  berberVillage(b) {
    const z0 = -90;
    b.p('peak', 0, 0, z0, 180, 46, 70, '#a98a62', { col: false, ry: 0.05 });
    b.cols.push({ x: -45, z: z0, r: 35 }, { x: 0, z: z0, r: 35 }, { x: 45, z: z0, r: 35 });
    for (let i = 0; i < 30; i++) {
      const x = -70 + b.r() * 140, t = 1 - Math.abs(x) / 90;
      const y = Math.max(0, t * 46 * (0.35 + b.r() * 0.4));
      const z = z0 + 35 * (1 - (y / 46)) * 0.9;
      b.p('box', x, y - 1, z, 4, 3.5, 4, '#c9a676', { col: false });
      b.p('arch', x, y - 1, z + 2.05, 1.3, 2, 0.1, '#3c2c20', { col: false });
    }
    b.p('box', 8, 40, z0 + 2, 7, 5, 7, C.W, { col: false }).p('box', 13, 40, z0 + 2, 2.4, 10, 2.4, C.W, { col: false });
  },

  port(b, o = {}) {
    // fishing harbour: quay, blue-and-white boats, nets, seafront cafes and the old town behind
    b.wall(-80, 34, 80, 34, 1.4, 3, C.ST2, false);
    b.p('disc', 0, 0.04, 44, 170, 0.1, 22, '#8f8a80', { col: false });
    for (let i = 0; i < 9; i++) {
      const x = -64 + i * 16;
      const hull = i % 3 === 0 ? '#1f5fae' : i % 3 === 1 ? '#f2f2f2' : '#c9302c';
      b.p('box', x, 0, 46, 2.6, 1.4, 8, hull, { col: false }).p('box', x, 1.4, 45, 2.2, 0.25, 6.5, '#f2f2f2', { col: false });
      b.p('box', x, 1.6, 44, 1.6, 1.3, 2, '#e6e6e6', { col: false }).p('cyl', x, 1.6, 47, 0.12, 6, 0.12, '#dddddd', { col: false });
      b.cols.push({ x, z: 46, r: 3 });
    }
    for (let i = 0; i < 10; i++) b.p('sphere', -70 + i * 15, 0, 38, 2.4, 0.8, 1.6, '#3a6a8a', { col: false });
    b.cafe(-30, 28, Math.PI);
    b.cafe(30, 28, Math.PI);
    fabric(b, { R: 90, inner: 34, zs: [[-30, 4], [-66, 4]], reserved: [[0, 40, 180, 30]] });
    if (o.lighthouse !== false) B.lighthouse(b, { x: 70, z: 20 });
    if (o.kasbah) B.kasbah(b, { x: -40, z: -110, flag: true });
  },
  lighthouse(b, o = {}) {
    const x = o.x ?? 0, z = o.z ?? -40;
    b.p('cyl', x, 0, z, 5, 22, 5, C.W).p('cyl', x, 22, z, 3.4, 3, 3.4, C.R, { col: false });
    b.p('sphere', x, 25.2, z, 2.4, 2.4, 2.4, '#fff7cc', { col: false, glow: true });
    b.p('box', x + 6, 0, z, 8, 4, 6, C.W);
  },
  forest(b, o = {}) {
    for (let i = 0; i < 70; i++) {
      const a = b.r() * Math.PI * 2, rr = 30 + b.r() * 110;
      b.olive(Math.cos(a) * rr, Math.sin(a) * rr, 1.4 + b.r() * 0.8);
    }
    for (let i = 0; i < 12; i++) {
      const a = b.r() * Math.PI * 2, rr = 32 + b.r() * 40;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      b.p('box', x, 0, z, 6, 4, 6, '#efe7d8').p('roof', x, 4, z, 7, 3.4, 7, C.T, { col: false });
    }
    if (o.snow) B.mountain(b, { x: 0, z: -170, r: 70, h: 60, snow: true, c: '#6f7c5a', c2: '#5d6a4a' });
  },
  wetland(b) {
    b.p('disc', 0, 0.05, -70, 230, 0.1, 120, C.WA, { col: false });
    for (let i = 0; i < 30; i++) {
      const x = -80 + b.r() * 160, z = -70 + (b.r() - 0.5) * 80;
      b.p('cyl', x, 0, z, 0.15, 1.4, 0.15, '#d9586f', { col: false }).p('sphere', x, 1.6, z, 0.7, 0.6, 1.1, '#f08ea0', { col: false });
    }
    for (let i = 0; i < 20; i++) b.p('cone', -110 + b.r() * 220, 0, -10 - b.r() * 20, 1.5, 3 + b.r() * 2, 1.5, '#7b9a4c', { col: false });
    B.mountain(b, { x: -70, z: -190, r: 60, h: 50, c: '#6f7c5a', c2: '#5d6a4a' });
  },
  synagogue(b) {
    b.p('box', 0, 0, -45, 26, 9, 18, C.W);
    for (let i = 0; i < 6; i++) b.p('arch', -10 + i * 4, 2, -35.9, 2, 3.5, 0.2, C.B, { col: false });
    b.p('box', 0, 9, -45, 26.4, 0.6, 18.4, C.B, { col: false });
    b.p('dome', 0, 9.6, -45, 6, 4, 6, C.W, { col: false });
    B.town(b, { count: 10, ring: 50, flat: true });
  },
  monument(b) {
    b.p('box', 0, 0, -36, 8, 2, 8, C.ST).p('box', 0, 2, -36, 3, 18, 3, C.W).p('sphere', 0, 21, -36, 3, 3, 3, C.R, { col: false, glow: true });
    B.town(b, { count: 18, ring: 55 });
  },
  dam(b) {
    b.p('disc', 0, 0.05, -90, 200, 0.1, 110, C.WA, { col: false });
    b.wall(-80, -30, 80, -30, 9, 6, '#b9b3a6', false);
    B.mountain(b, { x: -120, z: -120, r: 50, h: 40, c: '#6f7c5a', c2: '#5d6a4a' });
    B.mountain(b, { x: 120, z: -120, r: 50, h: 45, c: '#6f7c5a', c2: '#5d6a4a' });
  },

  beach(b) {
    // seaside resort: white hotels with glass balconies, pools, sunbeds, parasols, palms and a promenade
    for (let i = 0; i < 5; i++) {
      const x = -72 + i * 36;
      b.bld(x, -58, 28, 14, 4 + Math.floor(b.r() * 3), { style: S.HO, tint: '#ffffff' });
      b.p('box', x, 0.02, -36, 18, 0.25, 10, '#e9e4d8', { col: false });
      b.p('box', x, 0.1, -36, 15, 0.2, 7, '#3ec6d6', { col: false, glow: false });
      for (let k = 0; k < 4; k++) b.p('box', x - 7 + k * 4.6, 0.25, -29.5, 0.9, 0.35, 2.1, '#ffffff', { col: false });
    }
    for (let i = 0; i < 18; i++) {
      const x = -80 + i * 9.5, z = 36 + (i % 2) * 5;
      b.p('cyl', x, 0, z, 0.14, 2.6, 0.14, '#eeeeee', { col: false }).p('cone', x, 2.45, z, 3.6, 0.9, 3.6, i % 3 === 0 ? '#c9a46a' : i % 2 ? C.R : '#1f5fae', { col: false });
      b.p('box', x + 1.2, 0, z + 0.8, 0.8, 0.35, 2, '#f5f5f5', { col: false });
    }
    for (let i = 0; i < 12; i++) b.palm(-75 + i * 13.5, 26, 9 + b.r() * 3);
    for (let i = 0; i < 9; i++) b.streetlight(-72 + i * 18, 31, Math.PI);
    b.cafe(60, -24, 0);
  },

  town(b, o = {}) {
    // a real Tunisian town: shops and cafes on the main street, mosque, street lights, parked cars
    const mosque = [-22, -50, 22, 18];
    fabric(b, { R: o.R || (o.flat ? 70 : 85), inner: o.ring ? Math.max(30, o.ring - 10) : 34, reserved: o.noMosque ? [] : [mosque] });
    if (!o.noMosque) b.mosque(-22, -50, 16, 14, { ry: 0, mh: 18 });
    b.cafe(16, 27, 0.6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      if (b.biome === 'desert' || b.biome === 'oasis' || b.biome === 'coast') b.palm(Math.cos(a) * 29, Math.sin(a) * 29, 8 + b.r() * 3);
      else b.olive(Math.cos(a) * 29, Math.sin(a) * 29, 1.3);
    }
  },
};

// ---- Which landmark sits at which place (gov:index). Everything else gets a regional town.
const MAP = {
  'tunis:0': ['medina'], 'tunis:1': ['carthage'], 'tunis:2': ['sidibou'], 'tunis:3': ['bardo'], 'tunis:4': ['avenue'], 'tunis:5': ['beach'], 'tunis:6': ['minaretOnly'],
  'ariana:1': ['beach'], 'ariana:2': ['forest'], 'ariana:3': ['town', { flat: true }],
  'benarous:1': ['port', { lighthouse: false }], 'benarous:2': ['twinPeaks'], 'benarous:4': ['forest'], 'benarous:5': ['arch'],
  'manouba:2': ['dam'],
  'nabeul:0': ['medina', { mosqueZ: -60 }], 'nabeul:1': ['kasbah', { hill: '#c9b48a' }], 'nabeul:2': ['kasbah', {}], 'nabeul:3': ['carthageLite'], 'nabeul:4': ['lighthouse'], 'nabeul:5': ['wetland'], 'nabeul:6': ['beach'],
  'zaghouan:1': ['waterTemple'], 'zaghouan:2': ['mountain', { r: 80, h: 110 }], 'zaghouan:3': ['berberVillage'], 'zaghouan:4': ['temple'],
  'bizerte:0': ['port', { kasbah: true }], 'bizerte:1': ['lighthouse'], 'bizerte:2': ['wetland'], 'bizerte:3': ['port'], 'bizerte:4': ['beach'],
  'beja:1': ['temple'], 'beja:2': ['town', { noMosque: false }], 'beja:3': ['forest'], 'beja:4': ['kasbah', { hill: '#7f8a5a' }],
  'jendouba:1': ['temple', { solo: false }], 'jendouba:2': ['port', { kasbah: true, lighthouse: false }], 'jendouba:3': ['forest', { snow: true }], 'jendouba:4': ['temple'],
  'kef:0': ['kasbah', { hill: '#8d7f5e' }], 'kef:1': ['mesa'], 'kef:5': ['dam'],
  'siliana:1': ['arch'], 'siliana:2': ['berberVillage'], 'siliana:3': ['dam'], 'siliana:4': ['forest'],
  'sousse:0': ['walledMedina'], 'sousse:1': ['ribat'], 'sousse:2': ['port', { lighthouse: true }], 'sousse:3': ['town', { flat: true }],
  'monastir:0': ['ribat'], 'monastir:1': ['mausoleum'], 'monastir:2': ['beach'],
  'mahdia:0': ['walledMedina', { minX: -20 }], 'mahdia:1': ['lighthouse'], 'mahdia:2': ['amphitheatre'], 'mahdia:3': ['port'], 'mahdia:5': ['carthageLite'],
  'sfax:0': ['walledMedina'], 'sfax:1': ['ribat', { z: -62 }], 'sfax:2': ['port'], 'sfax:3': ['carthageLite'], 'sfax:4': ['beach'],
  'kairouan:0': ['greatMosque'], 'kairouan:1': ['basins'], 'kairouan:2': ['mausoleum'], 'kairouan:3': ['medina', { mosqueZ: -70 }],
  'kasserine:0': ['threeTemples'], 'kasserine:1': ['mountain', { r: 110, h: 150, snow: true }], 'kasserine:4': ['arch'],
  'sidibouzid:0': ['monument'],
  'gafsa:0': ['basins'], 'gafsa:1': ['kasbah', { hill: '#b39468' }], 'gafsa:3': ['mountain', { r: 90, h: 60, c: '#b07a4a', c2: '#9c6a3f' }], 'gafsa:5': ['oasis'],
  'tozeur:0': ['brickTown'], 'tozeur:1': ['oasis', { palms: 110 }], 'tozeur:2': ['saltLake'], 'tozeur:3': ['oasis', { wall: C.W }], 'tozeur:4': ['oasis', { palms: 40 }], 'tozeur:5': ['berberVillage'],
  'kebili:0': ['dunes', { oasis: true }], 'kebili:1': ['brickTown'], 'kebili:2': ['dunes', { n: 36, oasis: true }], 'kebili:3': ['oasis'], 'kebili:4': ['oasis'], 'kebili:5': ['dunes', { n: 30 }],
  'gabes:0': ['oasis', { palms: 90, wall: C.W }], 'gabes:1': ['troglodyte'], 'gabes:2': ['oasis'], 'gabes:4': ['oasis', { palms: 40 }], 'gabes:5': ['berberVillage'],
  'medenine:0': ['medina', { mosqueZ: -60 }], 'medenine:1': ['synagogue'], 'medenine:2': ['ksar'], 'medenine:3': ['beach'], 'medenine:4': ['town', { flat: true }],
  'tataouine:0': ['ksar'], 'tataouine:1': ['berberVillage'], 'tataouine:3': ['berberVillage'], 'tataouine:5': ['dunes', { n: 50 }], 'tataouine:6': ['dunes', { n: 30 }],
};
B.minaretOnly = (b) => { b.minaret(0, -40, 5, 30, C.S, C.GT); B.town(b, { count: 10, ring: 45 }); };
B.carthageLite = (b) => {
  for (let i = 0; i < 14; i++) b.p('box', -50 + b.r() * 100, 0, -30 - b.r() * 50, 2 + b.r() * 6, 0.8 + b.r() * 2.5, 2 + b.r() * 6, C.ST2);
  for (let i = 0; i < 6; i++) b.column(-20 + i * 7, -45, 4 + b.r() * 4);
};

export const LANDMARKS = [];
GOVERNORATES.forEach((g, gi) => {
  PLACES[gi].forEach((PL, pi) => {
    const pl = PL;
    const key = `${g.id}:${pi}`;
    const [type, opts] = MAP[key] || ['town', {}];
    const seed = (gi + 1) * 7919 + (pi + 1) * 104729;
    const b = new Builder(seed, g.id);
    b.biome = g.biome;
    // orient the layout away from the sea where possible: random-but-stable rotation
    (B[type] || B.town)(b, { biome: g.biome, ...(opts || {}) });
    // pick the rotation (of 12) that leaves the most structures clear of the national roads
    const r0 = rng(seed + 3)() * Math.PI * 2;
    let rot = r0, bestCost = Infinity;
    // large ground primitives (dam walls, ramparts, hills, reservoirs) are judged on their whole footprint,
    // not just their centre: a 160 m wall whose middle is clear can still cut a road with its ends
    const bigSamples = [];
    b.prims.forEach((p) => {
      const size = Math.max(p.sx, p.sz);
      if (size <= 30 || p.y > 3 || (p.g === 'disc' && p.c !== C.WA)) return;
      const c = Math.cos(p.ry || 0), sn = Math.sin(p.ry || 0), round = p.g !== 'box' && p.g !== 'arch';
      const nx = Math.max(2, Math.ceil(p.sx / 8)), nz = Math.max(1, Math.ceil(p.sz / 8));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        let lx = (i / nx - 0.5) * p.sx, lz = nz === 1 && p.sz < 8 ? 0 : (j / nz - 0.5) * p.sz;
        if (round) { lx *= 0.8; lz *= 0.8; if ((lx / (p.sx / 2)) ** 2 + (lz / (p.sz / 2)) ** 2 > 0.7) continue; }
        bigSamples.push([p.x + lx * c + lz * sn, p.z - lx * sn + lz * c, (p.g === 'box' && p.sy >= 2) || p.g === 'peak' ? 25 : 4]);
      }
    });
    // a dam may also slide off its map point (the reservoir sits in its own valley, never across a road)
    const OFFS = type === 'dam' ? [[0, 0], ...[40, 80, 120].flatMap((d) => Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * d, Math.sin(i * Math.PI / 4) * d]))] : [[0, 0]];
    let offX = 0, offZ = 0;
    for (const [ox, oz] of OFFS) for (let k = 0; k < 12; k++) {
      const a = r0 + (k / 12) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let cost = (ox || oz) ? 1 + Math.hypot(ox, oz) / 40 : 0;
      const pl = { x: PL.x + ox, z: PL.z + oz };
      // evaluate a sample of ~70 buildings / ~90 primitives per candidate rotation (fast start-up)
      const stB = Math.max(1, Math.floor(b.blds.length / 70)), stP = Math.max(1, Math.floor(b.prims.length / 90));
      for (let qi = 0; qi < b.blds.length; qi += stB) {
        const q = b.blds[qi];
        const wx = pl.x + q.x * ca - q.z * sa, wz = pl.z + q.x * sa + q.z * ca;
        if (distToRoad(wx, wz) < 7 + Math.max(q.w, q.d) / 2) cost += 1;
        if (!isLand(wx, wz)) cost += 2;
      }
      for (let pi2 = 0; pi2 < b.prims.length; pi2 += stP) {
        const p = b.prims[pi2];
        if (p.g === 'disc' || p.y > 3) continue;
        const size = Math.max(p.sx, p.sz);
        const wx = pl.x + p.x * ca - p.z * sa, wz = pl.z + p.x * sa + p.z * ca;
        if (distToRoad(wx, wz) < 9 + Math.min(size, 40) / 2) cost += size > 20 ? 6 : 1;
        if (p.g !== 'peak' && !isLand(wx, wz)) cost += size > 20 ? 12 : 2;
      }
      for (const [bx, bz, w] of bigSamples) {
        const wx = pl.x + bx * ca - bz * sa, wz = pl.z + bx * sa + bz * ca;
        if (distToRoad(wx, wz) < 10) cost += w;
      }
      if (cost < bestCost) { bestCost = cost; rot = a; offX = ox; offZ = oz; }
      if (cost === 0) break;
    }
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const tf = (x, z) => [PL.x + offX + x * cos - z * sin, PL.z + offZ + x * sin + z * cos];
    b.prims.forEach((p) => { const [x, z] = tf(p.x, p.z); p.x = x; p.z = z; p.ry -= rot; });
    b.cols.forEach((c) => { const [x, z] = tf(c.x, c.z); c.x = x; c.z = z; if (c.box) c.ry -= rot; });
    b.blds.forEach((q) => { const [x, z] = tf(q.x, q.z); q.x = x; q.z = z; q.ry -= rot; });
    b.signs.forEach((q) => { const [x, z] = tf(q.x, q.z); q.x = x; q.z = z; q.ry -= rot; });
    const tag = (e) => { if (e.grp) e.grp = `${key}#${e.grp}`; };
    [b.prims, b.blds, b.signs, b.cols].forEach((list) => list.forEach(tag));
    LANDMARKS.push({ id: key, gov: g.id, name: pl.name, type, x: pl.x, z: pl.z, prims: b.prims, blds: b.blds, signs: b.signs, colliders: b.cols, major: !!MAP[key] });
  });
});

// ---- Structural clean-up, world-wide. Any rule that removes one part of a structure removes the
// whole structure (no orphan roofs, domes, tanks, palm crowns or lamp heads left floating).
const corners = (q) => {
  const o = obbOf(q), cs = Math.cos(o.ry), sn = Math.sin(o.ry);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => [q.x + a * o.hw * cs + b * o.hd * sn, q.z - a * o.hw * sn + b * o.hd * cs]);
};
export const PRUNE_LOG = [];
export function pruneGroups(l, bad, stage = '') {
  const dead = new Set();
  const n0 = l.blds.length;
  const kill = (e) => { if (e.grp) dead.add(e.grp); else e._dead = true; };
  l.blds.forEach((q) => { if (bad(q, 'bld')) kill(q); });
  l.prims.forEach((p) => { if (bad(p, 'prim')) kill(p); });
  l.signs.forEach((q) => { if (bad(q, 'sign')) kill(q); });
  l.colliders.forEach((c) => { if (!c.grp && bad(c, 'col')) c._dead = true; });
  const alive = (e) => !e._dead && !(e.grp && dead.has(e.grp));
  l.blds = l.blds.filter(alive); l.prims = l.prims.filter(alive); l.signs = l.signs.filter(alive); l.colliders = l.colliders.filter(alive);
  supportPass(l);
  if (n0 !== l.blds.length) PRUNE_LOG.push([l.gov, stage, n0 - l.blds.length]);
  return dead.size;
}
// ungrouped elements above the ground need something under them
const topOf = (e) => (e.h != null ? (e.y || 0) + e.h : e.y + e.sy);
const halfOf = (e) => (e.w != null ? Math.max(e.w, e.d) / 2 : Math.max(e.sx, e.sz) / 2);
function supportPass(l) {
  for (let it = 0; it < 3; it++) {
    const all = [...l.blds, ...l.prims];
    const before = l.prims.length;
    l.prims = l.prims.filter((p) => {
      if (p.grp || p.y <= 0.6 || p.g === 'disc') return true;
      return all.some((o) => o !== p && (o.y || 0) < p.y && topOf(o) >= p.y - 0.8 && Math.hypot(o.x - p.x, o.z - p.z) <= halfOf(o) + Math.min(halfOf(p), 4) + 0.5);
    });
    if (l.prims.length === before) break;
  }
}

const ROAD_RULES = (e, kind) => {
  if (kind === 'bld') {
    if (corners(e).some(([x, z]) => !isLand(x, z))) return true;                       // never over the sea
    if ((e.y || 0) !== 0 || Math.max(e.w, e.d) > 40) return false;
    return (Math.max(e.w, e.d) <= 24 && distToRoad(e.x, e.z) <= 7 + Math.max(e.w, e.d) / 2) || corners(e).some(([x, z]) => distToRoad(x, z) < 7.6);
  }
  if (kind === 'sign') return !isLand(e.x, e.z) || distToRoad(e.x, e.z) <= 7.5;
  if (kind === 'col') return e.r <= 20 && distToRoad(e.x, e.z) <= 7 + e.r;
  const size = Math.max(e.sx, e.sz);
  if (e.g === 'disc' || e.g === 'peak' || size > 40) return false;
  if (e.y <= 3 && distToRoad(e.x, e.z) <= 8 + size * 0.71) return true;
  return size <= 30 && e.y <= 0.6 && !isLand(e.x, e.z);
};
LANDMARKS.forEach((l) => pruneGroups(l, ROAD_RULES, 'roads/sea'));

// ---- inland water (dam reservoirs, basins): scattered decor never grows out of it
export const WATER_DISCS = [];
LANDMARKS.forEach((l) => l.prims.forEach((p) => { if (p.g === 'disc' && p.c === C.WA) WATER_DISCS.push({ x: p.x, z: p.z, a: p.sx / 2, b: p.sz / 2, ry: p.ry || 0 }); }));
export const inWater = (x, z, pad = 2) => WATER_DISCS.some((w) => {
  const dx = x - w.x, dz = z - w.z, c = Math.cos(w.ry), s = Math.sin(w.ry);
  const u = dx * c - dz * s, v = dx * s + dz * c;
  return (u / (w.a + pad)) ** 2 + (v / (w.b + pad)) ** 2 < 1;
});
LANDMARKS.forEach((l) => pruneGroups(l, (e, kind) => kind === 'bld' && (e.y || 0) === 0 && inWater(e.x, e.z, 0), 'water'));

// Large round colliders (hills, ridges) never reach onto the asphalt: trim them back to the road edge
LANDMARKS.forEach((l) => {
  l.colliders = l.colliders.filter((c) => {
    if (c.box || c.r <= 8) return true;
    const d = distToRoad(c.x, c.z);
    if (d >= c.r + ROAD_WIDTH / 2 + 0.5) return true;
    c.r = d - ROAD_WIDTH / 2 - 0.5;
    return c.r >= 3;
  });
});

// Long walls (ramparts, dam walls) that a road still crosses get an opening where the road passes,
// like a real bab: the wall is split into solid pieces either side, crenellations and colliders follow.
export const WALL_CUTS = [];
const GAP = ROAD_WIDTH / 2 + 3;
LANDMARKS.forEach((l) => {
  const add = [], addCols = [], gaps = [];
  l.prims = l.prims.filter((p) => {
    if (p.g !== 'box' || p.sy < 0.5 || p.y > 3 || Math.max(p.sx, p.sz) <= 24) return true;
    const along = p.sx >= p.sz ? 'x' : 'z', Lw = along === 'x' ? p.sx : p.sz, c = Math.cos(p.ry), sn = Math.sin(p.ry);
    const at = (t) => (along === 'x' ? [p.x + t * c, p.z - t * sn] : [p.x + t * sn, p.z + t * c]);
    const n = Math.ceil(Lw / 1), keep = [];
    let blocked = false;
    for (let i = 0; i < n; i++) { const t = -Lw / 2 + (i + 0.5) * (Lw / n); const [x, z] = at(t); const ok = distToRoad(x, z) > GAP; keep.push(ok); if (!ok) blocked = true; }
    if (!blocked) return true;
    // contiguous solid runs
    const runs = []; let st = null;
    keep.forEach((k, i) => { if (k && st === null) st = i; if ((!k || i === n - 1) && st !== null) { const en = k ? i + 1 : i; runs.push([st, en]); st = null; } });
    const col = l.colliders.findIndex((q) => q.box && Math.abs(q.x - p.x) < 0.01 && Math.abs(q.z - p.z) < 0.01);
    if (col >= 0) l.colliders.splice(col, 1);
    runs.forEach(([a0, a1]) => {
      const len = (a1 - a0) * (Lw / n); if (len < 2) return;
      const t = -Lw / 2 + ((a0 + a1) / 2) * (Lw / n), [x, z] = at(t);
      const q = { ...p, x, z, ...(along === 'x' ? { sx: len } : { sz: len }) };
      add.push(q);
      const sx = along === 'x' ? len : p.sx, sz = along === 'x' ? p.sz : len;
      addCols.push({ x, z, hw: sx / 2, hd: sz / 2, ry: p.ry, box: true, r: Math.hypot(sx, sz) / 2, grp: p.grp });
    });
    WALL_CUTS.push([l.id, l.type, Math.round(p.x), Math.round(p.z), Math.round(Lw), runs.length]);
    // crenellations / small parts standing on the removed stretch would float: drop them
    const inGap = (e) => { const dx = e.x - p.x, dz = e.z - p.z; const u = along === 'x' ? dx * c - dz * sn : dx * sn + dz * c; const v = along === 'x' ? dx * sn + dz * c : dx * c - dz * sn;
      if (Math.abs(u) > Lw / 2 + 0.5 || Math.abs(v) > (along === 'x' ? p.sz : p.sx) / 2 + 0.6) return false;
      const i = Math.min(n - 1, Math.max(0, Math.floor((u + Lw / 2) / (Lw / n)))); return !keep[i]; };
    gaps.push(inGap);
    return false;
  });
  if (gaps.length) l.prims = l.prims.filter((e) => !(e.y > 1 && Math.max(e.sx, e.sz) < 6 && gaps.some((f) => f(e))));
  l.prims.push(...add); l.colliders.push(...addCols);
});


// Mountains: nothing is built inside a massif (it would look buried or sliced)
const PEAKS = [];
LANDMARKS.forEach((l) => l.prims.forEach((p) => { if (p.g === 'peak') PEAKS.push({ x: p.x, z: p.z, r: Math.min(p.sx, p.sz) * 0.42 }); }));
LANDMARKS.forEach((l) => pruneGroups(l, (e, kind) => kind === 'bld' && PEAKS.some((m) => Math.hypot(m.x - e.x, m.z - e.z) < m.r + halfOf(e) * 0.5), 'mountain'));

// Neighbouring landmarks never interpenetrate: major landmarks keep their buildings, later ones yield
{
  const order = LANDMARKS.map((l, i) => i).sort((a, b) => (LANDMARKS[b].major - LANDMARKS[a].major) || (LANDMARKS[b].blds.length - LANDMARKS[a].blds.length));
  const grid = new Map();
  const key = (x, z) => Math.floor(x / 30) + ',' + Math.floor(z / 30);
  order.forEach((li) => {
    const l = LANDMARKS[li];
    pruneGroups(l, (e, kind) => {
      if (kind !== 'bld' || (e.y || 0) > 0) return false;
      const o = obbOf(e);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const cell = grid.get((Math.floor(e.x / 30) + i) + ',' + (Math.floor(e.z / 30) + j));
        if (cell) for (const [lj, ob] of cell) if (lj !== li && obbOverlap(o, ob)) return true;
      }
      return false;
    }, 'overlap');
    l.blds.forEach((q) => { if ((q.y || 0) > 0) return; const k = key(q.x, q.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([li, obbOf(q)]); });
  });
}

// Trees, palms, lamp posts and stalls never grow out of a house: drop any small grounded structure
// whose base stands inside another structure's footprint (any landmark).
{
  const grid = new Map();
  const cell = (x, z) => Math.floor(x / 30) + ',' + Math.floor(z / 30);
  const add = (o) => { const k = cell(o.x, o.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); };
  LANDMARKS.forEach((l) => {
    l.blds.forEach((q) => { if (!(q.y > 0)) add({ ...obbOf(q), grp: q.grp }); });
    // solid masonry too: walls, gates, arches, towers
    l.prims.forEach((p) => { if ((p.g === 'box' || p.g === 'arch' || p.g === 'cyl') && p.y <= 0.6 && p.sy >= 2 && Math.max(p.sx, p.sz) >= 3 && Math.max(p.sx, p.sz) <= 60) add({ ...obbOf(p), grp: p.grp || `solo:${l.id}:${p.x}:${p.z}`, self: p }); });
  });
  const insideAny = (p) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get((Math.floor(p.x / 30) + i) + ',' + (Math.floor(p.z / 30) + j));
      if (!list) continue;
      for (const o of list) {
        if ((o.grp && o.grp === p.grp) || o.self === p) continue;
        const cs = Math.cos(o.ry), sn = Math.sin(o.ry), dx = p.x - o.x, dz = p.z - o.z;
        if (Math.abs(dx * cs - dz * sn) < o.hw + 0.4 && Math.abs(dx * sn + dz * cs) < o.hd + 0.4) return true;
      }
    }
    return false;
  };
  LANDMARKS.forEach((l) => pruneGroups(l, (e, kind) => kind === 'prim' && e.y <= 0.6 && e.g !== 'disc' && e.g !== 'peak' && Math.max(e.sx, e.sz) < 3.5 && insideAny(e), 'inside-building'));
}

