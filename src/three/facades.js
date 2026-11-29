// Procedural Tunisian facades: one texture atlas of wall styles, applied to instanced buildings by a
// shader that tiles door / shop / window / balcony bays to each building's real size (3 m floors).
import * as THREE from 'three';

export const STYLE = { whiteBlue: 0, cream: 1, sand: 2, whiteGreen: 3, brick: 4, earth: 5, stone: 6, modern: 7, minaret: 8, hotel: 9 };
const ROWS = 10, COLS = 4, CELL = 256;

const PAL = [
  { wall: '#f2efe7', acc: '#1f5fae', acc2: '#2f86d6', frame: '#ffffff', grille: '#1f5fae' }, // white & Sidi Bou Said blue
  { wall: '#e7dabd', acc: '#7a6550', acc2: '#3f6f8f', frame: '#f4eee0', grille: '#2b2b2b' }, // cream (Sousse / Sfax)
  { wall: '#d4ba88', acc: '#5a4630', acc2: '#7b5a3a', frame: '#e3cfa4', grille: '#2b2b2b' }, // old sandstone
  { wall: '#f1eee5', acc: '#2c7a55', acc2: '#2c7a55', frame: '#ffffff', grille: '#2c7a55' }, // Kairouan white & green
  { wall: '#c48d57', acc: '#5a3a22', acc2: '#6b4528', frame: '#b07a46', grille: '#3a2a1c' }, // Tozeur brick
  { wall: '#cdac7d', acc: '#4a3826', acc2: '#5c4630', frame: '#bf9e70', grille: '#3a2a1c' }, // earthen ksour
  { wall: '#bdb2a0', acc: '#7a4a2a', acc2: '#6a3d22', frame: '#d6cdbd', grille: '#2b2b2b' }, // north-west stone
  { wall: '#ece5d8', acc: '#9aa3ad', acc2: '#c9ced3', frame: '#f6f2ea', grille: '#555' }, // modern apartments
  { wall: '#cfa66a', acc: '#a77c45', acc2: '#2f7a55', frame: '#ddb97f', grille: '#8a6436' }, // Hafsid minaret stone
  { wall: '#f7f6f2', acc: '#7fb6cf', acc2: '#ffffff', frame: '#ffffff', grille: '#ffffff' }, // resort hotel
];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function plaster(ctx, x0, y0, p, r, ground, style) {
  ctx.fillStyle = p.wall;
  ctx.fillRect(x0, y0, CELL, CELL);
  // grain + stains
  for (let i = 0; i < 900; i++) {
    const d = r() < 0.5;
    ctx.fillStyle = d ? `rgba(60,45,30,${r() * 0.06})` : `rgba(255,255,255,${r() * 0.08})`;
    ctx.fillRect(x0 + r() * CELL, y0 + r() * CELL, 1 + r() * 4, 1 + r() * 4);
  }
  for (let i = 0; i < 4; i++) {
    const x = x0 + r() * CELL;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + CELL);
    g.addColorStop(0, 'rgba(80,60,40,0)'); g.addColorStop(1, `rgba(80,60,40,${0.04 + r() * 0.06})`);
    ctx.fillStyle = g; ctx.fillRect(x, y0, 6 + r() * 14, CELL);
  }
  if (ground) {
    const g = ctx.createLinearGradient(0, y0 + CELL - 50, 0, y0 + CELL);
    g.addColorStop(0, 'rgba(70,55,40,0)'); g.addColorStop(1, 'rgba(70,55,40,0.28)');
    ctx.fillStyle = g; ctx.fillRect(x0, y0 + CELL - 50, CELL, 50);
  }
  if (style === STYLE.brick) {
    ctx.strokeStyle = 'rgba(90,55,25,0.45)'; ctx.lineWidth = 1;
    for (let y = 0; y < CELL; y += 9) {
      ctx.beginPath(); ctx.moveTo(x0, y0 + y); ctx.lineTo(x0 + CELL, y0 + y); ctx.stroke();
      for (let x = (y / 9) % 2 ? 0 : 11; x < CELL; x += 22) { ctx.beginPath(); ctx.moveTo(x0 + x, y0 + y); ctx.lineTo(x0 + x, y0 + y + 9); ctx.stroke(); }
    }
    // raised geometric diamond band (Ouled el Hadef)
    ctx.fillStyle = 'rgba(120,70,35,0.55)';
    for (let x = 8; x < CELL; x += 30) {
      ctx.beginPath(); ctx.moveTo(x0 + x, y0 + 30); ctx.lineTo(x0 + x + 10, y0 + 20); ctx.lineTo(x0 + x + 20, y0 + 30); ctx.lineTo(x0 + x + 10, y0 + 40); ctx.fill();
    }
  }
  if (style === STYLE.stone || style === STYLE.minaret || style === STYLE.sand) {
    ctx.strokeStyle = 'rgba(70,55,35,0.22)'; ctx.lineWidth = 1.5;
    for (let y = 0; y < CELL; y += 28) {
      ctx.beginPath(); ctx.moveTo(x0, y0 + y); ctx.lineTo(x0 + CELL, y0 + y); ctx.stroke();
      for (let x = (y / 28) % 2 ? 0 : 30; x < CELL; x += 60) { ctx.beginPath(); ctx.moveTo(x0 + x, y0 + y); ctx.lineTo(x0 + x, y0 + y + 28); ctx.stroke(); }
    }
  }
}

function louvres(ctx, x, y, w, h, col) {
  ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
  for (let yy = y + 4; yy < y + h; yy += 6) { ctx.beginPath(); ctx.moveTo(x + 2, yy); ctx.lineTo(x + w - 2, yy); ctx.stroke(); }
}

function windowBay(ctx, gctx, x0, y0, p, r, style, balcony) {
  const W = balcony ? 84 : 70, H = balcony ? 150 : 100;
  const x = x0 + (CELL - W) / 2, y = y0 + (balcony ? 52 : 70);
  if (style === STYLE.earth) {
    ctx.fillStyle = '#2b2118'; ctx.fillRect(x0 + 110, y0 + 90, 36, 44);
    gctx.fillStyle = '#ffb24d'; gctx.fillRect(x0 + 112, y0 + 92, 32, 40);
    return;
  }
  if (style === STYLE.minaret) {
    // Hafsid decorative panel: framed lattice of diamonds with a small arched opening
    ctx.fillStyle = 'rgba(110,75,35,0.35)'; ctx.fillRect(x0 + 40, y0 + 30, 176, 196);
    ctx.strokeStyle = p.acc; ctx.lineWidth = 6; ctx.strokeRect(x0 + 40, y0 + 30, 176, 196);
    ctx.strokeStyle = 'rgba(90,60,25,0.8)'; ctx.lineWidth = 3;
    for (let k = -200; k < 200; k += 22) {
      ctx.beginPath(); ctx.moveTo(x0 + 40 + k, y0 + 30); ctx.lineTo(x0 + 40 + k + 196, y0 + 226); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 216 - k, y0 + 30); ctx.lineTo(x0 + 216 - k - 196, y0 + 226); ctx.stroke();
    }
    ctx.fillStyle = p.wall; ctx.fillRect(x0 + 34, y0 + 18, 188, 12); ctx.fillRect(x0 + 34, y0 + 226, 188, 12);
    if (balcony) {
      ctx.fillStyle = '#2a2015'; ctx.beginPath(); ctx.moveTo(x0 + 110, y0 + 200); ctx.lineTo(x0 + 110, y0 + 120); ctx.arc(x0 + 128, y0 + 120, 18, Math.PI, 0); ctx.lineTo(x0 + 146, y0 + 200); ctx.fill();
    }
    return;
  }
  if (style === STYLE.hotel || style === STYLE.modern) {
    const gw = style === STYLE.hotel ? 190 : 110, gh = style === STYLE.hotel ? 160 : 110;
    const gx = x0 + (CELL - gw) / 2, gy = y0 + (style === STYLE.hotel ? 40 : 60);
    ctx.fillStyle = p.frame; ctx.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const g = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    g.addColorStop(0, '#8fbfd6'); g.addColorStop(1, '#3b5f75');
    ctx.fillStyle = g; ctx.fillRect(gx, gy, gw, gh);
    gctx.fillStyle = '#ffd59a'; gctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(gx + gw / 2 - 2, gy, 4, gh);
    if (balcony || style === STYLE.hotel) {
      ctx.fillStyle = 'rgba(240,240,240,0.95)'; ctx.fillRect(x0 + 10, gy + gh - 4, CELL - 20, 10);
      ctx.fillStyle = 'rgba(210,235,245,0.55)'; ctx.fillRect(x0 + 10, gy + gh - 50, CELL - 20, 46);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(x0 + 10, gy + gh - 50, CELL - 20, 46);
    } else if (r() < 0.6) {
      ctx.fillStyle = '#d9d9d9'; ctx.fillRect(x0 + 180, y0 + 190, 46, 30); // AC unit
      ctx.fillStyle = '#aaa'; ctx.beginPath(); ctx.arc(x0 + 203, y0 + 205, 10, 0, 7); ctx.fill();
    }
    return;
  }
  // frame + glass
  ctx.fillStyle = p.frame; ctx.fillRect(x - 6, y - 6, W + 12, H + 12);
  ctx.fillStyle = '#1d2630'; ctx.fillRect(x, y, W, H);
  const g = ctx.createLinearGradient(x, y, x + W, y + H);
  g.addColorStop(0, 'rgba(150,190,220,0.45)'); g.addColorStop(1, 'rgba(20,30,40,0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, W, H);
  gctx.fillStyle = '#ffcc80'; gctx.fillRect(x, y, W, H);
  ctx.fillStyle = p.frame; ctx.fillRect(x + W / 2 - 2, y, 4, H);
  // shutters, half open
  const sh = style === STYLE.cream && r() < 0.5 ? p.acc2 : p.acc;
  louvres(ctx, x - 30, y - 2, 26, H + 4, sh);
  louvres(ctx, x + W + 4, y - 2, 26, H + 4, sh);
  if (style === STYLE.whiteBlue || style === STYLE.whiteGreen) {
    // curved iron grille (moucharabieh-style)
    ctx.strokeStyle = p.grille; ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + (i * W) / 6, y); ctx.lineTo(x + (i * W) / 6, y + H); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(x + W / 2, y + H, W / 2 + 4, 18, 0, Math.PI, 0); ctx.stroke();
  }
  // sill
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x - 10, y + H + 6, W + 20, 6);
  if (balcony) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x0 + 24, y + H + 12, CELL - 48, 8);
    ctx.fillStyle = '#e8e2d4'; ctx.fillRect(x0 + 24, y + H + 4, CELL - 48, 9);
    ctx.strokeStyle = p.grille; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0 + 26, y + H - 40); ctx.lineTo(x0 + CELL - 26, y + H - 40); ctx.stroke();
    for (let xx = x0 + 30; xx < x0 + CELL - 26; xx += 10) { ctx.beginPath(); ctx.moveTo(xx, y + H - 40); ctx.lineTo(xx, y + H + 4); ctx.stroke(); }
    if (r() < 0.6) {
      ['#d94a6a', '#e86f2c', '#c2306a'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x0 + 50 + i * 70 + r() * 20, y + H - 46, 9 + r() * 5, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#4f7a35'; ctx.fillRect(x0 + 40, y + H - 40, 3, 4);
    }
  }
}

function doorBay(ctx, gctx, x0, y0, p, r, style) {
  const W = style === STYLE.earth ? 70 : 96, H = style === STYLE.earth ? 130 : 178;
  const x = x0 + (CELL - W) / 2, y = y0 + CELL - H;
  // stone surround
  ctx.fillStyle = style === STYLE.brick || style === STYLE.earth ? p.frame : '#d8c39a';
  ctx.beginPath(); ctx.moveTo(x - 14, y0 + CELL); ctx.lineTo(x - 14, y + W / 2); ctx.arc(x + W / 2, y + W / 2, W / 2 + 14, Math.PI, 0); ctx.lineTo(x + W + 14, y0 + CELL); ctx.fill();
  // door leaf
  ctx.fillStyle = style === STYLE.earth ? '#5a4128' : p.acc;
  ctx.beginPath(); ctx.moveTo(x, y0 + CELL); ctx.lineTo(x, y + W / 2); ctx.arc(x + W / 2, y + W / 2, W / 2, Math.PI, 0); ctx.lineTo(x + W, y0 + CELL); ctx.fill();
  // studded Tunisian pattern
  if (style !== STYLE.earth) {
    ctx.fillStyle = 'rgba(20,20,25,0.85)';
    for (let k = 0; k < 18; k++) {
      const a = Math.PI + (k / 17) * Math.PI;
      ctx.beginPath(); ctx.arc(x + W / 2 + Math.cos(a) * (W / 2 - 10), y + W / 2 + Math.sin(a) * (W / 2 - 10), 2.6, 0, 7); ctx.fill();
    }
    for (let k = 0; k < 6; k++) {
      ctx.beginPath(); ctx.arc(x + 12, y + W / 2 + 14 + k * 18, 2.6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + W - 12, y + W / 2 + 14 + k * 18, 2.6, 0, 7); ctx.fill();
    }
    // diamond motif
    const cx = x + W / 2, cy = y + W / 2 + 60;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 20, cy + Math.sin(a) * 26, 2.6, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#e8e0cc'; ctx.fillRect(x + W / 2 - 2, y + 20, 4, H - 20);
  } else {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    for (let xx = x + 8; xx < x + W; xx += 12) { ctx.beginPath(); ctx.moveTo(xx, y + 20); ctx.lineTo(xx, y0 + CELL); ctx.stroke(); }
  }
  // lantern glow above door
  gctx.fillStyle = '#ffcf87'; gctx.fillRect(x + W / 2 - 8, y - 22, 16, 14);
  ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x + W / 2 - 8, y - 22, 16, 14);
  ctx.fillStyle = '#ffe9b0'; ctx.fillRect(x + W / 2 - 5, y - 19, 10, 8);
}

function shopBay(ctx, gctx, x0, y0, p, r) {
  const W = 210, H = 160, x = x0 + 23, y = y0 + CELL - H;
  ctx.fillStyle = '#2a241e'; ctx.fillRect(x, y, W, H);
  gctx.fillStyle = '#ffd08a'; gctx.fillRect(x, y + 30, W, H - 30);
  // shelves with goods
  const goods = ['#d9532b', '#e8b33a', '#8a3a7a', '#3b8a5a', '#c94040', '#e0d2b0', '#2f6fa8'];
  for (let s = 0; s < 3; s++) {
    ctx.fillStyle = '#5a4630'; ctx.fillRect(x + 6, y + 60 + s * 34, W - 12, 4);
    for (let i = 0; i < 12; i++) { ctx.fillStyle = goods[(i + s * 3) % goods.length]; ctx.fillRect(x + 10 + i * 16, y + 40 + s * 34, 11, 20); }
  }
  // roller shutter half up
  ctx.fillStyle = '#9ea3a6'; ctx.fillRect(x, y, W, 34);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let yy = y + 4; yy < y + 34; yy += 5) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + W, yy); ctx.stroke(); }
  ctx.fillStyle = p.frame; ctx.fillRect(x - 6, y - 8, W + 12, 8);
}

let atlas = null;
export function facadeAtlas() {
  if (atlas) return atlas;
  const mk = () => { const c = document.createElement('canvas'); c.width = COLS * CELL; c.height = ROWS * CELL; return c; };
  const cc = mk(), gc = mk();
  const ctx = cc.getContext('2d'), gctx = gc.getContext('2d');
  gctx.fillStyle = '#000'; gctx.fillRect(0, 0, gc.width, gc.height);
  for (let s = 0; s < ROWS; s++) {
    const p = PAL[s];
    for (let col = 0; col < COLS; col++) {
      const r = rng(s * 97 + col * 13 + 5);
      const x0 = col * CELL, y0 = s * CELL;
      plaster(ctx, x0, y0, p, r, col < 2, s);
      if (col === 0) doorBay(ctx, gctx, x0, y0, p, r, s);
      else if (col === 1) { if (s === STYLE.minaret) windowBay(ctx, gctx, x0, y0, p, r, s, false); else if (s === STYLE.hotel) windowBay(ctx, gctx, x0, y0, p, r, s, false); else shopBay(ctx, gctx, x0, y0, p, r); }
      else windowBay(ctx, gctx, x0, y0, p, r, s, col === 3);
    }
  }
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  atlas = { color: tex(cc, true), glow: tex(gc, false) };
  return atlas;
}

export const facadeUniforms = { uNight: { value: 0 } };

export function facadeMaterial() {
  const a = facadeAtlas();
  const m = new THREE.MeshStandardMaterial({ map: a.color, roughness: 0.88, metalness: 0.02 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = { value: a.glow };
    sh.uniforms.uNight = facadeUniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aStyle;
varying vec2 vFac; varying float vRoof; varying float vFront; varying float vW; varying float vH; varying float vStyle; varying float vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 bSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vRoof = step(0.5, abs(normal.y));
vFront = step(0.5, normal.z);
bool sideX = abs(normal.x) > 0.5;
vFac = vec2(sideX ? (position.z + 0.5) * bSc.z : (position.x + 0.5) * bSc.x, position.y * bSc.y);
vW = sideX ? bSc.z : bSc.x;
vH = bSc.y;
vStyle = aStyle;
vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.311);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uGlow; uniform float uNight;
varying vec2 vFac; varying float vRoof; varying float vFront; varying float vW; varying float vH; varying float vStyle; varying float vSeed;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
vec3 bGlow = vec3(0.0);
{
  float st = mod(vStyle, 16.0);
  float shop = step(15.5, vStyle);
  if (vRoof > 0.5) {
    float n = bHash(floor(vFac * 0.7));
    diffuseColor.rgb *= vec3(0.84 + n * 0.08);
  } else {
    float nb = max(1.0, floor(vW / 3.4 + 0.5));
    float bay = vW / nb;
    vec2 cu = vec2(vFac.x / bay, vFac.y / 3.0);
    float fl = floor(cu.y), ci = floor(cu.x);
    float h = bHash(vec2(ci + vSeed * 31.0, fl + st * 7.0));
    float col = 2.0;
    if (fl < 0.5) {
      col = h < 0.25 ? 0.0 : 2.0;
      if (vFront > 0.5) {
        if (shop > 0.5) col = h < 0.7 ? 1.0 : 0.0;
        if (abs(ci - floor(nb * 0.5)) < 0.5) col = shop > 0.5 ? 1.0 : 0.0;
      }
    } else {
      col = h < 0.32 ? 3.0 : 2.0;
    }
    vec2 f = fract(cu);
    if (vFac.y > vH - 0.6 || (st > 7.5 && st < 8.5 && fl < 0.5 && vFront < 0.5)) { f = vec2(0.08, 0.05); col = 2.0; }
    vec2 g = vec2(0.25, 1.0 / ${ROWS}.0);
    vec2 auv = vec2((col + f.x) * 0.25, 1.0 - (st + 1.0 - f.y) / ${ROWS}.0);
    vec4 fac = textureGrad(map, auv, dFdx(cu) * g, dFdy(cu) * g);
    diffuseColor *= fac;
    float lit = step(0.58, bHash(vec2(ci * 3.1 + vSeed * 17.0, fl * 5.7)));
    bGlow = textureGrad(uGlow, auv, dFdx(cu) * g, dFdy(cu) * g).rgb * uNight * lit;
  }
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += bGlow * vec3(1.0, 0.72, 0.42) * 0.55;`);
  };
  return m;
}

// ---- generic atlas material for signs (cell index per instance)
export function atlasMaterial(canvas, cols, rows, emissive = 0.35) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: emissive, roughness: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
vec2 cellOff = vec2(mod(aCell, ${cols}.0), floor(aCell / ${cols}.0));
vMapUv = vec2((cellOff.x + uv.x) / ${cols}.0, 1.0 - (cellOff.y + 1.0 - uv.y) / ${rows}.0);
vEmissiveMapUv = vMapUv;`);
  };
  return m;
}

export const SHOP_SIGNS = [
  ['مقهى', 'CAFE', '#1f5fae'], ['حانوت', 'GROCERY', '#2c7a55'], ['صيدلية', 'PHARMACY', '#1d8a4a'], ['مخبزة', 'BAKERY', '#a0522d'],
  ['حلاق', 'BARBER', '#333'], ['مطعم', 'RESTAURANT', '#b0201f'], ['مرطبات', 'PASTRY SHOP', '#c2306a'], ['خضر و غلال', 'FRUIT & VEG', '#3b8a3a'],
  ['صناعات تقليدية', 'HANDICRAFTS', '#8a5a2b'], ['عطور', 'PERFUMES', '#6b3f8a'], ['جزار', 'BUTCHER', '#9b1c1c'], ['مكتبة', 'BOOKSHOP', '#1f4f7a'],
  ['نزل', 'HOTEL', '#0f5a78'], ['سوق', 'SOUK', '#b07a2a'], ['تاكسيفون', 'PHONE SHOP', '#e0a020'], ['شواء', 'GRILL', '#7a2f1a'],
];

export function shopSignCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024; // 2 cols x 8 rows of 512x128
  const ctx = c.getContext('2d');
  SHOP_SIGNS.forEach(([ar, fr, bg], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    ctx.fillStyle = bg; ctx.fillRect(x, y, 512, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 6; ctx.strokeRect(x + 6, y + 6, 500, 116);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = "700 46px 'Noto Kufi Arabic', 'Segoe UI', sans-serif"; ctx.fillText(ar, x + 256, y + 46, 470);
    ctx.font = "800 30px Manrope, 'Segoe UI', sans-serif"; ctx.fillText(fr, x + 256, y + 98, 470);
    if (fr === 'PHARMACY') { ctx.fillStyle = '#7CFC00'; ctx.fillRect(x + 30, y + 44, 40, 14); ctx.fillRect(x + 43, y + 31, 14, 40); }
  });
  return c;
}
