// Procedural textures (no network assets): Tunisian flag, emblem decal, ground detail, water normals, labels.
import * as THREE from 'three';

const RED = '#e70013';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function star(ctx, cx, cy, R, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? R : r;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

// Crescent + star inside the white disc, centred at (cx, cy) with disc radius R.
export function drawEmblem(ctx, cx, cy, R) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx + R * 0.19, cy, R * 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = RED;
  star(ctx, cx + R * 0.24, cy, R * 0.45, R * 0.18, Math.PI);
}

let flagTex, emblemTex;
export function flagTexture() {
  if (flagTex) return flagTex;
  const [c, ctx] = canvas(600, 400);
  ctx.fillStyle = RED; ctx.fillRect(0, 0, 600, 400);
  drawEmblem(ctx, 300, 200, 100);
  flagTex = new THREE.CanvasTexture(c);
  flagTex.colorSpace = THREE.SRGBColorSpace;
  flagTex.anisotropy = 4;
  return flagTex;
}
export function emblemTexture() {
  if (emblemTex) return emblemTex;
  const [c, ctx] = canvas(512, 512);
  // thin gold ring around the disc for a premium badge look
  ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(256, 256, 236, 0, Math.PI * 2); ctx.stroke();
  drawEmblem(ctx, 256, 256, 224);
  emblemTex = new THREE.CanvasTexture(c);
  emblemTex.colorSpace = THREE.SRGBColorSpace;
  emblemTex.anisotropy = 4;
  return emblemTex;
}

export function noiseTexture(size = 256) {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 110 + Math.random() * 100;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.5; ctx.filter = 'blur(1.5px)'; ctx.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function waterNormals(size = 256) {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  const h = (x, y) => {
    const u = (x / size) * Math.PI * 2, v = (y / size) * Math.PI * 2;
    return Math.sin(u * 3 + v * 2) * 0.5 + Math.sin(u * 7 - v * 5) * 0.25 + Math.sin(u * 13 + v * 11) * 0.12 + Math.cos(v * 4 - u) * 0.3;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const n = new THREE.Vector3(-dx * 2.5, -dy * 2.5, 1).normalize();
    const i = (y * size + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function asphaltTexture() {
  const [c, ctx] = canvas(128, 512);
  ctx.fillStyle = '#3a3a3e'; ctx.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.08})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 512, 2, 2);
  }
  ctx.fillStyle = '#e9e6dc'; ctx.fillRect(6, 0, 4, 512); ctx.fillRect(118, 0, 4, 512);
  ctx.fillStyle = '#f2c14e';
  for (let y = 0; y < 512; y += 128) ctx.fillRect(61, y, 6, 70);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function labelTexture(text, sub) {
  const [c, ctx] = canvas(512, 128);
  ctx.font = "700 44px Manrope, 'Noto Kufi Arabic', system-ui, sans-serif";
  const w = Math.min(500, Math.max(ctx.measureText(text).width, sub ? 200 : 0) + 56);
  const x0 = (512 - w) / 2;
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  ctx.beginPath(); ctx.roundRect(x0, 10, w, sub ? 108 : 70, 34); ctx.fill();
  ctx.strokeStyle = 'rgba(231,0,19,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 46, 480);
  if (sub) { ctx.font = "500 26px Manrope, 'Noto Kufi Arabic', system-ui, sans-serif"; ctx.fillStyle = '#e8d6a8'; ctx.fillText(sub, 256, 92, 470); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
