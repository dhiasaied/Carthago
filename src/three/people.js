// Tunisian people: one instanced renderer for every pedestrian, passenger, shopper and crowd in the game.
// Stylised to match the player character (large rounded head, simple shapes), with archetypes taken from
// the reference photos and from everyday Tunisian dress: jebba and chechia, safsari, blouza and fouta,
// hijab with a long dress or tunic, the southern chech, contemporary casual and office wear, elders with a
// cane or a couffin basket, and schoolchildren in the blue and pink school smocks with backpacks.
import * as THREE from 'three';

// ---- archetypes ------------------------------------------------------------------------------------
// top/sleeve/bottom/shoe colours, hair style and colour, head cover, robe, accessories, scale, age
export const ARCH = [
  // from the reference photos
  { id: 'hoodie', skin: '#d9a07a', hair: ['curly', '#1b1716'], top: '#5fd65a', band: '#d49be3', collar: '#d49be3', bottom: '#2c3548', shoes: '#f2f2ee', age: 'young' },
  { id: 'bob', skin: '#e3b48c', hair: ['bob', '#a5503f'], top: '#3fa3ad', collar: '#f39a3a', bottom: '#2c3548', shoes: '#6b4430', female: true },
  { id: 'sweater', skin: '#e7c09a', hair: ['swept', '#25424a'], top: '#2f4a5e', collar: '#7ec3e3', bottom: '#5a5f66', shoes: '#3a2a22' },
  { id: 'glasses', skin: '#efc6a6', hair: ['swept', '#c76b3a'], top: '#8fc8ec', bottom: '#2b4a7a', shoes: '#f2f2ee', band: '#6b4430', glasses: true },
  { id: 'tealsuit', skin: '#7a4c34', hair: ['puff', '#2b1d18'], top: '#2fb8a0', bottom: '#2fb8a0', shoes: '#e8527a', female: true, collar: '#e8d2c0' },
  { id: 'redskirt', skin: '#f0caa8', hair: ['long', '#e8c06a'], top: '#f2e8d0', bottom: '#e8523f', skirt: 'knee', shoes: '#e8c040', female: true },
  { id: 'suit', skin: '#e7c09a', hair: ['swept', '#5a3a22'], top: '#2b3f6a', bottom: '#2b3f6a', shoes: '#6b4430', collar: '#f4f4f2', tie: '#c8102e', beard: '#5a3a22' },
  // Tunisian everyday and traditional dress
  { id: 'jebbaElder', skin: '#c58f6a', hair: ['short', '#cfcfcf'], top: '#efe8d6', bottom: '#efe8d6', robe: true, shoes: '#e8b33a', cover: ['chechia', '#b3121f'], beard: '#d8d8d8', cane: true, age: 'old' },
  { id: 'jebbaMan', skin: '#b98a68', hair: ['short', '#2b211b'], top: '#d9d2c0', bottom: '#d9d2c0', robe: true, shoes: '#8a5a2b', cover: ['chechia', '#b3121f'] },
  { id: 'safsari', skin: '#d9a888', hair: ['short', '#1b1716'], top: '#f6f2e8', bottom: '#f6f2e8', robe: true, shoes: '#3a2a22', cover: ['safsari', '#f6f2e8'], female: true },
  { id: 'blouza', skin: '#d9a888', hair: ['bun', '#1b1716'], top: '#c2306a', bottom: '#d64545', skirt: 'fouta', shoes: '#e8b33a', female: true, collar: '#e8c46a' },
  { id: 'hijabDress', skin: '#e3b48c', hair: ['short', '#1b1716'], top: '#6a4a8a', bottom: '#6a4a8a', robe: true, shoes: '#2b2b2e', cover: ['hijab', '#d8c8e8'], female: true },
  { id: 'hijabJeans', skin: '#d9a888', hair: ['short', '#1b1716'], top: '#3f7f6a', bottom: '#2b4a7a', shoes: '#f2f2ee', cover: ['hijab', '#1f2a44'], female: true, long: true },
  { id: 'chech', skin: '#a8724f', hair: ['short', '#1b1716'], top: '#7a5a3a', bottom: '#7a5a3a', robe: true, shoes: '#c9a46a', cover: ['chech', '#f2f0ea'], beard: '#2b211b' },
  { id: 'casualMan', skin: '#c99a74', hair: ['short', '#1b1716'], top: '#c8001a', bottom: '#2b4a7a', shoes: '#f2f2ee', cover: ['cap', '#1c1c1e'], age: 'young' },
  { id: 'casualWoman', skin: '#e3b48c', hair: ['ponytail', '#3a2418'], top: '#f2c200', bottom: '#2b4a7a', shoes: '#f2f2ee', female: true, age: 'young' },
  { id: 'grandma', skin: '#c58f6a', hair: ['short', '#d8d8d8'], top: '#2b2b33', bottom: '#2b2b33', robe: true, shoes: '#2b2b2e', cover: ['hijab', '#f4f1e8'], female: true, basket: true, age: 'old' },
  { id: 'schoolBoy', skin: '#d9a07a', hair: ['short', '#1b1716'], top: '#3f7fd6', bottom: '#2c3548', shoes: '#1c1c1e', backpack: '#c8001a', age: 'child' },
  { id: 'schoolGirl', skin: '#e3b48c', hair: ['ponytail', '#1b1716'], top: '#e88ab8', bottom: '#2c3548', shoes: '#1c1c1e', backpack: '#1f5fae', female: true, age: 'child' },
];
export const ARCH_ID = Object.fromEntries(ARCH.map((a, i) => [a.id, i]));
// who you meet where: the south is more traditional, the big coastal towns more contemporary
const MIX = {
  south: { jebbaElder: 4, jebbaMan: 4, safsari: 3, chech: 5, grandma: 3, hijabDress: 3, hijabJeans: 1, casualMan: 2, schoolBoy: 2, schoolGirl: 2, hoodie: 1, sweater: 1 },
  medina: { jebbaElder: 3, jebbaMan: 3, safsari: 3, blouza: 2, grandma: 2, hijabDress: 3, hijabJeans: 2, casualMan: 2, casualWoman: 1, schoolBoy: 1, schoolGirl: 1, hoodie: 1, bob: 1, sweater: 1 },
  city: { hoodie: 3, bob: 3, sweater: 3, glasses: 2, tealsuit: 2, redskirt: 1, suit: 3, casualMan: 3, casualWoman: 3, hijabJeans: 3, hijabDress: 2, jebbaElder: 1, grandma: 1, schoolBoy: 2, schoolGirl: 2 },
  beach: { hoodie: 2, casualMan: 4, casualWoman: 4, bob: 2, redskirt: 1, glasses: 1, schoolBoy: 2, schoolGirl: 2, hijabJeans: 2 },
};
const SOUTH = ['desert', 'oasis', 'steppe'];
export function pickArch(rnd, biome, place = 'city') {
  const m = MIX[place === 'medina' ? 'medina' : place === 'beach' ? 'beach' : SOUTH.includes(biome) ? 'south' : 'city'];
  const list = Object.entries(m), tot = list.reduce((a, [, w]) => a + w, 0);
  let r = rnd * tot;
  for (const [k, w] of list) { if ((r -= w) < 0) return ARCH_ID[k]; }
  return 0;
}
export const archFromSeed = (seed, biome, place) => pickArch(((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1, biome, place);

// ---- geometry --------------------------------------------------------------------------------------
const G = {
  shoe: new THREE.BoxGeometry(0.12, 0.08, 0.24).translate(0, -0.82, 0.04),
  leg: new THREE.CylinderGeometry(0.07, 0.065, 0.78, 8).translate(0, -0.39, 0),
  torso: new THREE.CapsuleGeometry(0.19, 0.32, 4, 10).scale(1, 1, 0.75).translate(0, 1.12, 0),
  band: new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12).scale(1, 1, 0.76).translate(0, 0.9, 0),
  robe: new THREE.CylinderGeometry(0.21, 0.3, 0.9, 12).scale(1, 1, 0.8).translate(0, 0.47, 0),
  knee: new THREE.CylinderGeometry(0.2, 0.28, 0.42, 12).scale(1, 1, 0.8).translate(0, 0.72, 0),
  tunic: new THREE.CylinderGeometry(0.21, 0.25, 0.32, 12).scale(1, 1, 0.8).translate(0, 0.78, 0),
  arm: new THREE.CapsuleGeometry(0.06, 0.42, 4, 8).translate(0, -0.25, 0),
  hand: new THREE.SphereGeometry(0.055, 8, 6).translate(0, -0.52, 0),
  neck: new THREE.CylinderGeometry(0.055, 0.06, 0.1, 8).translate(0, 1.42, 0),
  head: new THREE.SphereGeometry(1, 18, 14).scale(0.16, 0.175, 0.155).translate(0, 1.6, 0),
  ear: new THREE.SphereGeometry(1, 8, 6).scale(0.025, 0.05, 0.035),
  eye: new THREE.SphereGeometry(1, 8, 6).scale(0.022, 0.03, 0.012),
  nose: new THREE.SphereGeometry(0.026, 8, 6).translate(0, 1.575, 0.158),
  brow: new THREE.BoxGeometry(0.06, 0.016, 0.01),
  collar: new THREE.TorusGeometry(0.095, 0.03, 6, 16).rotateX(Math.PI / 2).scale(1.1, 1, 0.9).translate(0, 1.38, 0),
  tie: new THREE.BoxGeometry(0.05, 0.3, 0.02).translate(0, 1.18, 0.15),
  glasses: new THREE.BoxGeometry(0.2, 0.04, 0.02).translate(0, 1.615, 0.155),
  beard: new THREE.SphereGeometry(1, 10, 8).scale(0.12, 0.08, 0.09).translate(0, 1.49, 0.07),
  cane: new THREE.CylinderGeometry(0.018, 0.018, 0.92, 6).translate(0, 0.46, 0),
  backpack: new THREE.BoxGeometry(0.26, 0.32, 0.13).translate(0, 1.1, -0.19),
  basket: new THREE.BoxGeometry(0.3, 0.2, 0.16).translate(0, -0.58, 0.06),
  // hair styles (centred on the head)
  hair_short: new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0, 1.61, -0.01),
  hair_swept: new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48).scale(1.02, 1.05, 1.06).translate(0, 1.615, -0.01),
  hair_curly: new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.05, 1.25, 1.05).translate(0, 1.62, 0),
  hair_bob: new THREE.SphereGeometry(0.178, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.66).scale(1.06, 1.02, 1.04).translate(0, 1.6, -0.012),
  hair_long: new THREE.SphereGeometry(0.178, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1.06, 1.25, 1.05).translate(0, 1.56, -0.02),
  hair_bun: new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.61, -0.01),
  hair_puff: new THREE.SphereGeometry(0.2, 12, 10).scale(1.1, 0.9, 1).translate(0, 1.74, -0.02),
  hair_ponytail: new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.61, -0.01),
  hair_extra_bun: new THREE.SphereGeometry(0.07, 8, 6).translate(0, 1.7, -0.13),
  hair_extra_tail: new THREE.CapsuleGeometry(0.045, 0.2, 4, 6).translate(0, 1.5, -0.17),
  hair_extra_quiff: new THREE.SphereGeometry(1, 8, 6).scale(0.12, 0.06, 0.1).translate(0, 1.77, 0.05),
  // head covers
  chechia: new THREE.CylinderGeometry(0.115, 0.13, 0.11, 14).translate(0, 1.76, -0.01),
  hijab: new THREE.SphereGeometry(0.185, 16, 12, Math.PI * 0.72, Math.PI * 1.56, 0, Math.PI * 0.78).translate(0, 1.6, -0.01),
  hijabNeck: new THREE.CylinderGeometry(0.12, 0.2, 0.22, 12).translate(0, 1.38, -0.01),
  safsariHead: new THREE.SphereGeometry(0.19, 16, 12, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.8).translate(0, 1.6, -0.01),
  safsariBody: new THREE.CylinderGeometry(0.22, 0.36, 1.42, 14).scale(1, 1, 0.82).translate(0, 0.74, -0.01),
  chech: new THREE.TorusGeometry(0.15, 0.06, 8, 16).rotateX(Math.PI / 2).translate(0, 1.7, -0.01),
  chechTop: new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0, 1.64, -0.01),
  cap: new THREE.SphereGeometry(0.172, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 1.62, -0.01),
  capVisor: new THREE.BoxGeometry(0.18, 0.02, 0.12).translate(0, 1.66, 0.19),
};
const BLACK = '#121214';

export class PeopleBatch {
  constructor(capacity = 200) {
    this.cap = capacity;
    this.group = new THREE.Group();
    this.d = new THREE.Object3D(); this.c = new THREE.Color(); this.m = new THREE.Matrix4(); this.base = new THREE.Matrix4(); this.tmp = new THREE.Matrix4(); this.e = new THREE.Euler();
    this.meshes = {};
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    this.mk = (key, n) => {
      const m = new THREE.InstancedMesh(G[key], mat, n);
      m.count = 0; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      this.group.add(m); this.meshes[key] = { m, n: 0 };
      return m;
    };
    Object.keys(G).forEach((k) => this.mk(k, ['shoe', 'leg', 'arm', 'hand', 'ear', 'eye', 'brow'].includes(k) ? capacity * 2 : capacity));
  }
  put(key, matrix, color) {
    const e = this.meshes[key];
    if (e.n >= e.m.instanceMatrix.count) return;
    e.m.setMatrixAt(e.n, matrix); e.m.setColorAt(e.n, this.c.set(color)); e.n++;
  }
  // list: [{ x, z, h, arch?, seed?, mode: 'walk'|'stand'|'talk'|'wait'|'sit', color?, uniform?, gone? }] (local coords of the group)
  update(list, t) {
    Object.values(this.meshes).forEach((e) => (e.n = 0));
    const { base, m, tmp, d } = this;
    let i = 0;
    for (const p of list) {
      if (p.gone || i >= this.cap) continue;
      const A = ARCH[p.arch ?? Math.floor(Math.abs((p.seed ?? i) * 7 + 3)) % 7] || ARCH[0];   // staff without an archetype: contemporary adults
      const sc = A.age === 'child' ? 0.62 : A.age === 'old' ? 0.95 : A.female ? 0.95 : 1;
      const ph = t * (A.age === 'old' ? 4.5 : 6.5) + (p.seed ?? i) * 1.7;
      const walking = p.mode === 'walk', sw = walking ? Math.sin(ph) * (A.age === 'old' ? 0.35 : 0.55) : 0;
      const bob = walking ? Math.abs(Math.sin(ph)) * 0.04 : 0;
      d.position.set(p.x, bob * sc, p.z); d.rotation.set(0, p.h || 0, 0); d.scale.set(sc, sc, sc); d.updateMatrix(); base.copy(d.matrix);
      const top = p.uniform && p.color ? p.color : A.top;
      const limb = (key, x, y, rx, rz, color) => { this.e.set(rx, 0, rz); tmp.makeRotationFromEuler(this.e).setPosition(x, y, 0); m.multiplyMatrices(base, tmp); this.put(key, m, color); };
      // legs, shoes (hidden under a robe, the feet still step)
      const robe = A.robe || A.cover?.[0] === 'safsari';
      [-1, 1].forEach((s) => {
        const a = s * sw;
        if (!robe) limb('leg', s * 0.1, 0.86, a, 0, A.bottom);
        limb('shoe', s * 0.1, 0.86, a * (robe ? 0.4 : 1), 0, A.shoes);
      });
      if (robe && A.cover?.[0] !== 'safsari') this.put('robe', base, A.bottom);
      if (A.skirt === 'knee' || A.skirt === 'fouta') this.put('knee', base, A.bottom);
      if (A.long) this.put('tunic', base, A.top);
      if (A.cover?.[0] === 'safsari') { this.put('safsariBody', base, A.cover[1]); }
      this.put('torso', base, top);
      if (A.band) this.put('band', base, A.band);
      if (A.collar) this.put('collar', base, A.collar);
      if (A.tie) this.put('tie', base, A.tie);
      // arms: swing when walking, gesture when talking, one hand on the cane / basket
      [-1, 1].forEach((s) => {
        let rx = -s * sw * 0.9, rz = s * 0.06;
        if (p.mode === 'talk' && s > 0) { rx = -1.0 + Math.sin(t * 2.6 + (p.seed ?? 0)) * 0.35; rz = 0.25; }
        if ((A.cane || A.basket) && s < 0) { rx = -0.25; rz = -0.12; }
        limb('arm', s * 0.255, 1.35, rx, rz, A.cover?.[0] === 'safsari' ? A.cover[1] : top);
        limb('hand', s * 0.255, 1.35, rx, rz, A.skin);
        if (A.basket && s < 0) limb('basket', s * 0.255, 1.35, rx, rz, '#c9a050');
      });
      if (A.cane) { tmp.makeTranslation(-0.32, 0, 0.2); m.multiplyMatrices(base, tmp); this.put('cane', m, '#6b4a2f'); }
      if (A.backpack) this.put('backpack', base, A.backpack);
      // head and face
      this.put('neck', base, A.skin);
      this.put('head', base, A.skin);
      [-1, 1].forEach((s) => {
        tmp.makeTranslation(s * 0.16, 1.59, -0.005); m.multiplyMatrices(base, tmp); this.put('ear', m, A.skin);
        tmp.makeTranslation(s * 0.055, 1.6, 0.142); m.multiplyMatrices(base, tmp); this.put('eye', m, BLACK);
        tmp.makeTranslation(s * 0.058, 1.648, 0.14); m.multiplyMatrices(base, tmp); this.put('brow', m, A.hair[1]);
      });
      this.put('nose', base, A.skin);
      if (A.glasses) this.put('glasses', base, BLACK);
      if (A.beard) this.put('beard', base, A.beard);
      // hair (covered by a hijab, safsari or chech) and head covers
      const cover = A.cover?.[0];
      if (!['hijab', 'safsari', 'chech'].includes(cover)) {
        const hs = A.hair[0];
        this.put(`hair_${hs}`, base, A.hair[1]);
        if (hs === 'bun') this.put('hair_extra_bun', base, A.hair[1]);
        if (hs === 'ponytail') this.put('hair_extra_tail', base, A.hair[1]);
        if (hs === 'curly' || hs === 'swept') this.put('hair_extra_quiff', base, A.hair[1]);
      }
      if (cover === 'chechia') this.put('chechia', base, A.cover[1]);
      if (cover === 'hijab') { this.put('hijab', base, A.cover[1]); this.put('hijabNeck', base, A.cover[1]); }
      if (cover === 'safsari') this.put('safsariHead', base, A.cover[1]);
      if (cover === 'chech') { this.put('chech', base, A.cover[1]); this.put('chechTop', base, A.cover[1]); }
      if (cover === 'cap') { this.put('cap', base, A.cover[1]); this.put('capVisor', base, A.cover[1]); }
      i++;
    }
    Object.values(this.meshes).forEach((e) => { e.m.count = e.n; e.m.instanceMatrix.needsUpdate = true; e.m.instanceColor.needsUpdate = true; });
    return i;
  }
}
