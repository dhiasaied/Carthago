// Renders and simulates the venues near the player: souks, supermarkets, taxi ranks, shared-taxi,
// bus and louage stations. Static parts are merged; people, doors and vehicles are animated; every
// counter, merchant and vehicle is an interactive spot (E) when the player is on foot.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VENUES, toWorld } from '../data/venues.js';
import { layoutFor, mergeParts, MATS, signTexture } from './venueKit.js';
import { withLang } from '../i18n/core.js';
import { FleetBatch, MODELS, PLATE_CELLS } from './fleet.js';
import { traffic } from '../game/traffic.js';
import { walker, subject, register } from '../game/onfoot.js';
import { ride, startRide } from '../game/rides.js';
import { vehicle } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';
import { L } from '../i18n/core.js';
import { AISLES, SOUK_TRADES } from '../data/products.js';
import { useVenue, openModal, deliverCar, deliveryFee, louageDestinations, busDestinations, collectifRoutes, destName, findTicket, useTicket, basketTotal } from '../game/venueState.js';
import { charge } from '../game/trafficControl.js';
import { FUEL_BRANDS, FUEL_LAYOUT } from '../data/venues.js';
import { FUELS } from '../game/carcare.js';
import { useFuel, tickFuel, jobView, openPump } from '../game/fuelstation.js';
import { PeopleBatch, pickArch } from './people.js';
import { GOVERNORATES } from '../data/governorates.js';

// ---------------------------------------------------------------- crowd (instanced people)
const BODY = new THREE.CylinderGeometry(0.22, 0.28, 1.15, 8).translate(0, 0.95, 0);
const HEAD = new THREE.SphereGeometry(0.15, 10, 8).translate(0, 1.72, 0);
const LEGS = new THREE.BoxGeometry(0.34, 0.45, 0.2).translate(0, 0.22, 0);
const PMAT = new THREE.MeshStandardMaterial({ roughness: 0.9 });
class Crowd {
  constructor(n, biome, place) { this.b = new PeopleBatch(n); this.group = this.b.group; this.biome = biome; this.place = place; }
  update(people, t) {
    for (const p of people) { if (p.seed == null) p.seed = Math.random() * 1000; if (p.arch == null && !p.uniform) p.arch = pickArch(Math.random(), this.biome, this.place); }
    this.b.update(people, t);
  }
}
// move a person along a path (ping-pong, or once and vanish)
function walk(p, dt) {
  if (!p.path) return;
  p.t = p.t ?? 0; p.seg = p.seg ?? 0; p.dir = p.dir ?? 1;
  const a = p.path[p.seg], b = p.path[p.seg + p.dir] || null;
  if (!b) { if (p.once) { p.gone = true; return; } p.dir = -p.dir; return; }
  const dx = b[0] - p.x, dz = b[1] - p.z, d = Math.hypot(dx, dz);
  if (d < 0.2) { p.seg += p.dir; if (p.seg <= 0 && p.dir < 0) p.dir = 1; if (p.seg >= p.path.length - 1 && p.dir > 0 && !p.once) p.dir = -1; else if (p.seg >= p.path.length - 1 && p.once) p.gone = true; return; }
  const m = Math.min(d, (p.speed || 1) * dt);
  p.x += (dx / d) * m; p.z += (dz / d) * m; p.h = Math.atan2(dx, dz); p.mode = 'walk';
  void a;
}

// ---------------------------------------------------------------- station vehicles
// slots: parked -> (filling) -> leaving along a path -> gone -> arriving -> parked
function stationPaths(v, s) {
  const zr = v.d / 2 + 6.7;
  if (s.bus) return {
    arrive: [[v.w / 2 + 70, zr], [v.w / 2 + 4, zr], [s.x + 16, 1.5], [s.x + 7, s.z], [s.x, s.z]],
    leave: [[s.x, s.z], [s.x - 6, 1.5], [s.x - 16, zr], [s.x - 110, zr]],
    parkH: -Math.PI / 2,
  };
  return {
    arrive: [[v.w / 2 + 70, zr], [s.x + 7, zr], [s.x, v.d / 2 - 3], [s.x, s.z]],
    leave: [[s.x, s.z], [s.x, v.d / 2 - 3, 'rev'], [s.x - 9, zr], [s.x - 110, zr]],
    parkH: Math.PI,
  };
}
function moveAlong(s, dt, speed) {
  const pts = s.path, k = s.k;
  if (k >= pts.length - 1) return true;
  const b = pts[k + 1], dx = b[0] - s.x, dz = b[1] - s.z, d = Math.hypot(dx, dz);
  if (d < 0.4) { s.k++; return s.k >= pts.length - 1; }
  const m = Math.min(d, speed * dt);
  s.x += (dx / d) * m; s.z += (dz / d) * m;
  let th = Math.atan2(dx, dz) + (b[2] === 'rev' ? Math.PI : 0);
  let dh = th - s.h; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
  s.h += dh * Math.min(1, dt * 3.5);
  s.spin = (s.spin || 0) + (m / 0.36) * (b[2] === 'rev' ? -1 : 1);
  return false;
}

// ---------------------------------------------------------------- one venue
function Venue({ v }) {
  const L0 = useMemo(() => layoutFor(v), [v.id]);
  const geos = useMemo(() => mergeParts(L0.parts), [v.id]);
  const roof = useRef(), doorRefs = useRef([]);
  const fleet = useMemo(() => new FleetBatch(Math.max(4, (L0.slots?.length || 0) + (L0.parked?.length || 0))), [v.id]);
  const crowd = useMemo(() => new Crowd(Math.max(8, L0.people.length + 24), GOVERNORATES.find((g) => g.id === v.gov)?.biome, v.type === 'souk' ? 'medina' : 'city'), [v.id]);
  const people = useMemo(() => L0.people.map((p) => ({ ...p })), [v.id]);
  const rnd = useMemo(() => { let s = [...v.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 3); return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }, [v.id]);
  // destinations of each bay
  const dests = useMemo(() => (v.type === 'louage' ? louageDestinations(v) : v.type === 'bus' ? busDestinations(v) : v.type === 'collectif' ? collectifRoutes(v) : []), [v.id]);
  const slots = useMemo(() => (L0.slots || []).map((s, i) => {
    const P = stationPaths(v, s);
    return { ...s, x: s.x, z: s.z, h: P.parkH, P, state: 'parked', t: rnd() * 20, seats: Math.floor(rnd() * 6), dest: dests.length ? dests[i % dests.length] : null, plate: Math.floor(rnd() * PLATE_CELLS), color: s.color || MODELS[s.model].colors[0] };
  }), [v.id]);
  const parked = useMemo(() => (L0.parked || []).map((p, i) => {
    const keys = ['sedan', 'hatch', 'suv', 'wallys_iris', 'wallys_216', 'pickup', 'offroad', 'hatch', 'sedan'];
    const model = keys[i % keys.length];
    return { ...p, model, color: MODELS[model].colors[i % MODELS[model].colors.length], plate: (i * 7 + 3) % PLATE_CELLS, driver: i % 3 === 1, away: false };
  }), [v.id]);
  // drivers waiting by their cars offer rides (private hire), standing at the driver's door
  useMemo(() => parked.forEach((p) => { if (p.driver) { const sx = Math.cos(p.h), sz = -Math.sin(p.h); p.who = { x: p.x + sx * 1.4, z: p.z + sz * 1.4, h: p.h, color: '#2b3a55', mode: 'stand' }; people.push(p.who); } }), [v.id]);
  const signMats = useMemo(() => L0.signs.map((sg) => new THREE.MeshStandardMaterial({ map: sg.tex, emissiveMap: sg.tex, emissive: '#ffffff', emissiveIntensity: sg.emissive || 0.2, side: sg.double ? THREE.DoubleSide : THREE.FrontSide })), [v.id]);
  // destination boards over each bay (bilingual, like the hanging signs of a louage hall)
  const bayBoards = useMemo(() => slots.filter((s) => s.dest).map((s) => {
    const en = withLang('en', () => destName(s.dest)).toUpperCase(), ar = withLang('ar', () => destName(s.dest));
    const tex = s.bus ? signTexture({ w: 512, h: 160, bg: '#1c1c1e', fg: '#ffae00', lines: [[`${s.dest.line}  ${en}`, 52, 56, 'en', '#ffae00'], [ar, 46, 120, 'ar', '#ffae00', 700]] })
      : signTexture({ w: 512, h: 200, bg: '#ffffff', fg: '#c8001a', border: '#c8001a', lines: [[en, 64, 72], [ar, 58, 150, 'ar', '#c8001a', 700]] });
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.25, side: THREE.DoubleSide });
    const pos = s.louage ? [s.x, 4.6, s.z + 2.2] : s.bus ? [s.x, 2.95, -6.8] : [s.x, 2.4, s.z - 3.2];
    return { mat, pos, w: s.bus ? 2.4 : 2.2, h: s.bus ? 0.75 : 0.86 };
  }), [v.id]);
  const items = useMemo(() => [], []);
  const cs = Math.cos(v.h), sn = Math.sin(v.h);
  const local = (x, z) => { const dx = x - v.x, dz = z - v.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; };

  // interactive spots (world positions)
  useEffect(() => {
    const W = (x, z) => toWorld(v, x, z);
    const spots = L0.inter.map((it) => {
      const [x, z] = W(it.x, it.z);
      const base = { id: it.id, x, z, r: it.r };
      if (it.kind === 'aisle') return { ...base, icon: 'cart', label: () => L(`Browse · ${AISLES[it.aisle].en}`, `تصفّح · ${AISLES[it.aisle].ar}`), act: () => openModal({ type: 'aisle', venue: v.id, aisle: it.aisle }) };
      if (it.kind === 'till') return { ...base, icon: 'pay', label: () => (useVenue.getState().basket.length ? L(`Checkout · ${basketTotal()} DT`, `الدفع · ${basketTotal()} د.ت`) : L('Checkout (basket empty)', 'الصندوق (السلّة فارغة)')), act: () => openModal({ type: 'checkout', venue: v.id }) };
      if (it.kind === 'souk') return { ...base, icon: 'shop', label: () => L(`Merchant · ${SOUK_TRADES[it.trade].en}`, `التاجر · ${SOUK_TRADES[it.trade].ar}`), act: () => openModal({ type: 'souk', venue: v.id, trade: it.trade }) };
      if (it.kind === 'cafe') return { ...base, icon: 'cafe', label: () => L('Station cafe · coffee and sandwiches', 'مقهى المحطة · قهوة وكسكروت'), act: () => openModal({ type: 'cafe', venue: v.id }) };
      if (it.kind === 'guichet') return { ...base, icon: 'ticket', label: () => L('Ticket office · buy a ticket', 'شبّاك التذاكر · اقتنِ تذكرة'), act: () => openModal({ type: 'ticket', venue: v.id }) };
      if (it.kind === 'departures') return { ...base, icon: 'board', label: () => L('Departures board', 'لوحة الرحلات'), act: () => openModal({ type: 'ticket', venue: v.id, view: true }) };
      if (it.kind === 'pump') return { ...base, icon: 'fuel', label: () => L(`Pump ${it.pump} · refuel`, `المضخة ${it.pump} · تزوّد بالوقود`), act: () => { openPump(v, it.pump, it.side); if (useFuel.getState().pump) openModal({ type: 'pump', venue: v.id }); } };
      if (it.kind === 'cashier') return { ...base, icon: 'pay', label: () => L('Cashier · shop and card terminal', 'الصندوق · المتجر وجهاز الدفع'), act: () => openModal({ type: 'fuelshop', venue: v.id }) };
      if (it.kind === 'wash') return { ...base, icon: 'wash', label: () => L('Automatic car wash · pay terminal', 'غسل آلي · جهاز الدفع'), act: () => openModal({ type: 'service', venue: v.id, keys: ['wash_express', 'wash_full'] }) };
      if (it.kind === 'manual') return { ...base, icon: 'wash', label: () => L('Jet wash · token machine', 'غسل بالضغط · آلة القطع'), act: () => openModal({ type: 'service', venue: v.id, keys: ['manual'] }) };
      if (it.kind === 'vacuum') return { ...base, icon: 'wash', label: () => L('Vacuum cleaner', 'مكنسة السيارات'), act: () => openModal({ type: 'service', venue: v.id, keys: ['vacuum'] }) };
      if (it.kind === 'air') return { ...base, icon: 'air', label: () => L('Air and tyre-pressure calibrator', 'الهواء ومعايرة ضغط العجلات'), act: () => openModal({ type: 'service', venue: v.id, keys: ['air'] }) };
      if (it.kind === 'oil') return { ...base, icon: 'oil', label: () => L('Oil change bay', 'تغيير الزيت'), act: () => openModal({ type: 'service', venue: v.id, keys: ['oil_basic', 'oil_full'] }) };
      if (it.kind === 'barber') return { ...base, icon: 'barber', label: () => L('Barber · haircut or shave', 'الحلّاق · حلاقة الشعر أو اللحية'), act: () => openModal({ type: 'barber', venue: v.id }) };
      if (it.kind === 'deliver') return { ...base, icon: 'car', label: () => (Math.hypot(vehicle.x - x, vehicle.z - z) < 80 ? L('Car park', 'موقف السيارات') : L(`Have my car brought here · ${deliveryFee(v)} DT`, `أحضروا سيارتي إلى هنا · ${deliveryFee(v)} د.ت`)), act: () => { if (Math.hypot(vehicle.x - x, vehicle.z - z) >= 80) deliverCar(v); } };
      return null;
    }).filter(Boolean);
    // parked cars whose driver offers a ride: choose a destination, pay the driver on arrival
    parked.forEach((p, i) => {
      if (!p.driver) return;
      const [x, z] = W(p.x, p.z);
      const spot = { id: `${v.id}:car${i}`, x, z, r: 3.4, icon: 'car', label: () => L('Ask the driver for a ride', 'اطلب من السائق أن يوصلك'),
        act: () => { if (p.away) return; openModal({ type: 'taxi', venue: v.id, title: L('Private driver · fare paid on arrival', 'سائق خاصّ · تُدفع الأجرة عند الوصول'), onPick: (dest) => {
          p.away = true; spot.r = 0; if (p.who) p.who.gone = true;
          startRide({ mode: 'taxi', model: p.model, color: p.color, plate: p.plate, from: { x, z }, to: { x: dest.x, z: dest.z, name: destName(dest) }, fare: dest.price, payOnArrival: true });
        } }); } };
      spots.push(spot);
    });
    // vehicles you can board (positions refreshed every frame below)
    slots.forEach((s, i) => {
      const spot = { id: `${v.id}:slot${i}`, x: 0, z: 0, r: s.bus ? 4.5 : 3.2, icon: 'board', slot: s, label: () => slotLabel(v, s, slots), act: () => boardSlot(v, s, slots) };
      s.spot = spot; spots.push(spot);
    });
    return register(spots);
  }, [v.id]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05), t = state.clock.elapsedTime;
    const [wx, wz] = walker.active ? local(walker.x, walker.z) : [9999, 9999];
    // store: roof hidden while you are inside, automatic doors
    L0.doors.forEach((d, i) => {
      const near = Math.hypot(wx - d.x, wz - d.z) < 4.5 || people.some((p) => !p.gone && Math.hypot(p.x - d.x, p.z - d.z) < 3);
      const g = doorRefs.current[i]; if (!g) return;
      g.userData.o = THREE.MathUtils.damp(g.userData.o || 0, near ? 1 : 0, 6, dt);
      g.children[0].position.x = -d.w / 4 - g.userData.o * d.w / 2; g.children[1].position.x = d.w / 4 + g.userData.o * d.w / 2;
    });
    // people
    people.forEach((p) => { if (p.path) walk(p, dt); else p.mode = 'stand'; });
    // station vehicles: fill seats, depart, come back; passengers board and get off
    slots.forEach((s) => {
      s.t += dt;
      if (s.state === 'parked') {
        const fills = s.louage || v.type === 'collectif';
        if (fills) {
          if (s.t > 6 && rnd() < dt * 0.25 && s.seats < 8) {                        // someone walks to the van and gets in
            s.seats++; s.t = 0;
            people.push({ x: -v.w / 2 + 6 + rnd() * 6, z: s.bus ? -5 : 2, color: ['#2b3a55', '#7a2f2f', '#3b5a3a', '#c9a46a', '#f4f1e8'][s.seats % 5], h: 0, mode: 'walk', path: [[-v.w / 2 + 8, 2], [s.x + 1.3, s.z + 1.5]], once: true, speed: 1.3 });
          }
          if (s.seats >= 8 && s.t > 3) { s.state = 'leaving'; s.path = s.P.leave; s.k = 0; }
        } else if (s.t > (s.bus ? 45 : 28) + s.i * 3 && rnd() < dt * 0.2) { s.state = 'leaving'; s.path = s.P.leave; s.k = 0; }
      } else if (s.state === 'leaving') {
        if (moveAlong(s, dt, s.k < 1 ? 2.5 : 7)) { s.state = 'gone'; s.t = 0; }
      } else if (s.state === 'gone') {
        if (s.t > 14 + s.i * 2) { s.state = 'arriving'; s.path = s.P.arrive; s.k = 0; s.x = s.path[0][0]; s.z = s.path[0][1]; s.h = -Math.PI / 2; s.seats = 0; s.plate = Math.floor(rnd() * PLATE_CELLS); }
      } else if (s.state === 'arriving') {
        if (moveAlong(s, dt, s.k >= s.path.length - 2 ? 2.5 : 8)) {
          s.state = 'parked'; s.t = 0; s.h = s.P.parkH;
          for (let k = 0; k < 3 + Math.floor(rnd() * 3); k++) people.push({ x: s.x + 1.3, z: s.z + 1.2, color: ['#5a4a7a', '#1c1c1c', '#d9d2c0', '#8a5a3a'][k % 4], h: 0, mode: 'walk', path: [[s.x + 1.3, s.z + 1.2], [s.x + 2 + k, v.d / 2 - 1], [s.x + 4 + k * 2, v.d / 2 + 2]], once: true, speed: 1.2 });
        }
      }
      // boarding spot follows the vehicle; solid for the car and the walker
      if (s.spot) { const [x, z] = toWorld(v, s.x, s.z); s.spot.x = x; s.spot.z = z; s.spot.r = s.state === 'parked' ? (s.bus ? 4.5 : 3.2) : 0; }
      if (s.state !== 'gone') { const [x, z] = toWorld(v, s.x, s.z); traffic.push({ x, z, r: s.bus ? 2.6 : 2.1, fixed: true }); }
    });
    for (let i = people.length - 1; i >= 0; i--) if (people[i].gone && people[i].once) people.splice(i, 1);
    crowd.update(people, t);
    items.length = 0;
    parked.forEach((p) => { if (!p.away) items.push(p); });
    // buses at their platform keep the doors open while passengers board; taxis open the rear door for a fare
    slots.forEach((s) => { s.door = (s.door || 0) + (((s.bus && s.state === 'parked') || (s.state === 'parked' && s.t < 2.5 && s.seats > 0)) ? 1 - (s.door || 0) : -(s.door || 0)) * Math.min(1, dt * 2.5); });
    slots.forEach((s) => { if (s.state !== 'gone') items.push({ model: s.model, x: s.x, z: s.z, h: s.h, color: s.color, plate: s.plate, spin: s.spin, doors: s.door }); });
    fleet.update(items);
    for (const p of parked) { if (p.away) continue; const [x, z] = toWorld(v, p.x, p.z); traffic.push({ x, z, r: 2.0, fixed: true }); }
  });

  return (
    <group position={[v.x, 0, v.z]} rotation-y={v.h}>
      {geos.o && <mesh geometry={geos.o} material={MATS.o} castShadow receiveShadow />}
      {geos.e && <mesh geometry={geos.e} material={MATS.e} />}
      {geos.g && <mesh geometry={geos.g} material={MATS.g} />}
      {geos.r && <mesh ref={roof} geometry={geos.r} material={MATS.r} receiveShadow />}
      {L0.signs.map((sg, i) => <mesh key={i} position={[sg.x, sg.y, sg.z]} rotation-y={sg.ry || 0} material={signMats[i]}><planeGeometry args={[sg.w, sg.h]} /></mesh>)}
      {L0.doors.map((d, i) => (
        <group key={i} position={[d.x, 0, d.z + 0.1]} ref={(g) => (doorRefs.current[i] = g)}>
          <mesh position={[-d.w / 4, d.h / 2, 0]} material={MATS.g}><boxGeometry args={[d.w / 2, d.h, 0.06]} /></mesh>
          <mesh position={[d.w / 4, d.h / 2, 0]} material={MATS.g}><boxGeometry args={[d.w / 2, d.h, 0.06]} /></mesh>
        </group>
      ))}
      {bayBoards.map((b, i) => <mesh key={`b${i}`} position={b.pos} material={b.mat}><planeGeometry args={[b.w, b.h]} /></mesh>)}
      {v.type === 'collectif' && slots.map((s, i) => <mesh key={`p${i}`} position={[s.x, 1.2, s.z - 3.25]}><cylinderGeometry args={[0.05, 0.05, 2.4, 6]} /><meshStandardMaterial color="#5a5f66" /></mesh>)}
      {L0.fuel && <FuelDynamics v={v} />}
      <primitive object={crowd.group} />
      <primitive object={fleet.group} />
    </group>
  );
}

// ---------------------------------------------------------------- petrol station: live dispensers, hose, washes
function screenDraw(x, w, h, n, br, st) {
  x.fillStyle = '#0f1114'; x.fillRect(0, 0, w, h);
  x.fillStyle = br.bg; x.fillRect(0, 0, w, 30); x.fillStyle = br.fg === '#ffffff' && br.bg === '#ffffff' ? '#111' : br.fg; x.font = '800 20px Manrope, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.fillText(br.name.toUpperCase(), 10, 16); x.textAlign = 'right'; x.fillText(`PUMP ${n} · مضخة`, w - 10, 16);
  const g = st?.grade ? FUELS[st.grade] : null;
  x.textAlign = 'left'; x.fillStyle = g ? g.color : '#8b93a1'; x.font = '800 18px Manrope, sans-serif'; x.fillText(g ? g.en.toUpperCase() : 'SELECT FUEL · اختر الوقود', 10, 48);
  x.fillStyle = '#8b93a1'; x.font = '700 14px Manrope, sans-serif';
  x.fillText('PRICE / L  TND', 10, 72); x.fillText('LITRES', 10, 104); x.fillText('AMOUNT  TND', 10, 136);
  x.textAlign = 'right'; x.font = "900 28px 'Courier New', monospace";
  x.fillStyle = '#ffb020'; x.fillText(g ? g.price.toFixed(3) : '-.---', w - 10, 72);
  x.fillStyle = '#7dff9a'; x.fillText((st?.litres || 0).toFixed(2), w - 10, 104);
  x.fillStyle = '#ff5a4a'; x.fillText((st?.total || 0).toFixed(3), w - 10, 136);
}
function FuelDynamics({ v }) {
  const br = FUEL_BRANDS[v.brand], F = FUEL_LAYOUT;
  const screens = useMemo(() => F.pumps.flatMap((p) => [1, -1].map((side) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 152;
    screenDraw(c.getContext('2d'), 256, 152, p.n, br, null);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { p, side, c, t, mat: new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), last: '' };
  })), [v.id]);
  const numMats = useMemo(() => F.pumps.map((p) => {
    const t = signTexture({ w: 256, h: 128, bg: br.bg, fg: br.fg, lines: [[String(p.n), 100, 66, 'en', br.bg === '#ffffff' ? '#111' : br.fg]] });
    return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false });
  }), [v.id]);
  const hose = useRef(), nozzle = useRef(), gantry = useRef(), brushes = useRef([]), foam = useRef(), drops = useRef(), spray = useRef();
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion(), d: new THREE.Object3D() }), []);
  const local = (x, z) => { const dx = x - v.x, dz = z - v.z, c = Math.cos(v.h), s = Math.sin(v.h); return [dx * c - dz * s, dx * s + dz * c]; };
  const acc = useRef(0);
  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.05), T = st.clock.elapsedTime;
    { const S0 = useFuel.getState(); if (S0.pump?.venue === v.id || S0.job?.venue === v.id) tickFuel(dt); }
    const S = useFuel.getState(), P = S.pump && S.pump.venue === v.id ? S.pump : null, J = S.job && S.job.venue === v.id && !S.job.done ? S.job : null;
    // dispenser screens (10 Hz), the active one counts live
    acc.current += dt;
    if (acc.current > 0.1) {
      acc.current = 0;
      screens.forEach((sc) => {
        const live = P && P.n === sc.p.n ? P : null;
        const key = live ? `${live.grade}|${live.litres.toFixed(2)}|${live.total.toFixed(3)}` : '';
        if (key === sc.last) return;
        sc.last = key; screenDraw(sc.c.getContext('2d'), 256, 152, sc.p.n, br, live); sc.t.needsUpdate = true;
      });
    }
    // hose and nozzle from the dispenser to the filler cap (rear left of the car) while refuelling
    const on = P && (P.active || (P.litres > 0 && !P.paid));
    if (hose.current) hose.current.visible = !!on; if (nozzle.current) nozzle.current.visible = !!on;
    if (on && hose.current) {
      const p = F.pumps.find((q) => q.n === P.n);
      const cx = vehicle.x + Math.sin(vehicle.heading) * -1.0 + Math.cos(vehicle.heading) * 0.92, cz = vehicle.z + Math.cos(vehicle.heading) * -1.0 - Math.sin(vehicle.heading) * 0.92;
      const [lx, lz] = local(cx, cz);
      tmp.a.set(p.x + 0.62, 1.05, p.z + P.side * 0.34); tmp.b.set(lx, 0.9, lz);
      const len = tmp.a.distanceTo(tmp.b);
      hose.current.position.copy(tmp.a).add(tmp.b).multiplyScalar(0.5);
      hose.current.quaternion.setFromUnitVectors(tmp.up, tmp.b.clone().sub(tmp.a).normalize());
      hose.current.scale.set(1, len, 1);
      nozzle.current.position.copy(tmp.b); nozzle.current.rotation.set(0, Math.atan2(tmp.a.x - tmp.b.x, tmp.a.z - tmp.b.z), 0);
    }
    // automatic wash: gantry travels over the car, brushes spin, water and foam
    const W = F.wash;
    const washing = J && J.kind === 'wash', phase = washing ? jobView(J).phase : null;
    if (gantry.current) {
      gantry.current.position.z = washing ? W.z + Math.sin(J.t * 0.9) * (W.d / 2 - 2) : W.z - W.d / 2 + 1.2;
      brushes.current.forEach((b, i) => { if (b) { b.rotation[i < 2 ? 'y' : 'x'] += dt * (washing && ['brush', 'water', 'wax'].includes(phase) ? 14 : 0); b.visible = phase !== 'dry'; } });
    }
    if (foam.current) {
      foam.current.visible = washing && (phase === 'foam' || phase === 'brush');
      if (foam.current.visible) { const s = 0.6 + 0.4 * Math.sin(T * 6); foam.current.scale.set(1, s, 1); }
    }
    if (drops.current) {
      const m = drops.current, d = tmp.d, nDrop = washing && phase !== 'dry' ? 60 : 0;
      for (let i = 0; i < 60; i++) {
        if (i >= nDrop) { d.position.set(0, -50, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); continue; }
        const k = (i * 0.137 + T * 1.7) % 1;
        d.position.set(W.x + ((i * 0.618) % 1 - 0.5) * (W.w - 1.2), 3.3 - k * 3.2, (gantry.current?.position.z || W.z) + ((i * 0.37) % 1 - 0.5) * 0.8); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    // manual jet wash: a stream of droplets from the lance to the car
    if (spray.current) {
      const m = spray.current, d = tmp.d, MW = F.manual, active = J && J.kind === 'manual';
      for (let i = 0; i < 40; i++) {
        if (!active) { d.position.set(0, -50, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); continue; }
        const k = (i / 40 + T * 2.2) % 1;
        d.position.set(MW.x - MW.w / 2 + 0.6 + k * 2.2, 1.5 - k * 0.6 + Math.sin(i) * 0.1, MW.z + Math.sin(T * 1.3) * 2 + Math.cos(i) * 0.15); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  });
  const W = F.wash;
  return (
    <group>
      {screens.map((sc, i) => <mesh key={i} position={[sc.p.x, 1.55, sc.p.z + sc.side * 0.316]} rotation-y={sc.side > 0 ? 0 : Math.PI} material={sc.mat}><planeGeometry args={[0.82, 0.49]} /></mesh>)}
      {F.pumps.map((p, i) => <mesh key={i} position={[p.x, 2.18, p.z]} material={numMats[i]}><boxGeometry args={[0.5, 0.25, 0.68]} /></mesh>)}
      <mesh ref={hose} visible={false}><cylinderGeometry args={[0.025, 0.025, 1, 8]} /><meshStandardMaterial color="#111" roughness={0.6} /></mesh>
      <mesh ref={nozzle} visible={false}><boxGeometry args={[0.08, 0.1, 0.3]} /><meshStandardMaterial color={br.accent} /></mesh>
      <group ref={gantry} position={[W.x, 0, W.z - W.d / 2 + 1.2]}>
        {[-1, 1].map((s) => <mesh key={s} position={[s * (W.w / 2 - 0.5), 1.9, 0]}><boxGeometry args={[0.25, 3.8, 0.4]} /><meshStandardMaterial color="#3a3d42" metalness={0.5} /></mesh>)}
        <mesh position={[0, 3.7, 0]}><boxGeometry args={[W.w - 0.6, 0.3, 0.5]} /><meshStandardMaterial color={br.bg} /></mesh>
        {[-1, 1].map((s, i) => <mesh key={s} ref={(o) => (brushes.current[i] = o)} position={[s * 1.25, 1.35, 0]}><cylinderGeometry args={[0.45, 0.45, 2.4, 12]} /><meshStandardMaterial color={i ? '#1f5fae' : '#c8001a'} roughness={1} /></mesh>)}
        <mesh ref={(o) => (brushes.current[2] = o)} position={[0, 2.55, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.4, 0.4, 2.6, 12]} /><meshStandardMaterial color="#1f5fae" roughness={1} /></mesh>
      </group>
      <mesh ref={foam} visible={false} position={[W.x, 0.8, W.z]}><boxGeometry args={[2.0, 1.6, 4.2]} /><meshStandardMaterial color="#ffffff" transparent opacity={0.75} roughness={1} /></mesh>
      <instancedMesh ref={drops} args={[null, null, 60]} frustumCulled={false}><sphereGeometry args={[0.05, 5, 4]} /><meshStandardMaterial color="#9fd8ff" transparent opacity={0.8} /></instancedMesh>
      <instancedMesh ref={spray} args={[null, null, 40]} frustumCulled={false}><sphereGeometry args={[0.045, 5, 4]} /><meshStandardMaterial color="#c9ecff" transparent opacity={0.85} /></instancedMesh>
    </group>
  );
}

function slotLabel(v, s, slots) {
  const d = s.dest;
  if (v.type === 'taxi') {
    const head = slots.filter((x) => x.state === 'parked').sort((a, b) => a.x - b.x)[0];
    return head === s ? L('Take a taxi', 'خذ تاكسي') : L('Taxi rank · take the first taxi in line', 'محطة التاكسي · اركب التاكسي الأوّل');
  }
  if (!d) return '';
  const name = destName(d);
  if (v.type === 'collectif') return L(`Shared taxi to ${name} · ${d.price} DT · ${s.seats}/8`, `تاكسي جماعي إلى ${name} · ${d.price} د.ت · ${s.seats}/8`);
  const mode = v.type === 'bus' ? 'bus' : 'louage';
  const tk = findTicket(mode, v.id, d.id);
  const what = v.type === 'bus' ? L(`Bus line ${d.line} to ${name}`, `الحافلة ${d.line} إلى ${name}`) : L(`Louage to ${name} · ${s.seats}/8 seats`, `لواج إلى ${name} · ${s.seats}/8`);
  return tk ? L(`Board · ${what}`, `اركب · ${what}`) : L(`${what} · buy a ticket at the counter`, `${what} · اقتنِ تذكرة من الشبّاك`);
}
function boardSlot(v, s, slots) {
  if (s.state !== 'parked') return;
  const go = (dest, fare, payOnArrival, q = s) => {
    const [x, z] = toWorld(v, q.x, q.z);
    q.state = 'gone'; q.t = 0;
    startRide({ mode: v.type, model: q.model, color: q.color, plate: q.plate, from: { x, z }, to: { x: dest.x, z: dest.z, name: destName(dest) }, fare, payOnArrival });
  };
  if (v.type === 'taxi') {
    // you always take the first taxi in the rank
    const head = slots.filter((q) => q.state === 'parked').sort((a, b) => a.x - b.x)[0] || s;
    openModal({ type: 'taxi', venue: v.id, onPick: (dest) => go(dest, dest.price, true, head) });
    return;
  }
  const d = s.dest;
  if (v.type === 'collectif') {
    const st = useGame.getState();
    if (st.coins < d.price) { st.toast(L('Not enough dinars', 'لا يكفي رصيدك'), `${d.price} ${L('DT', 'د.ت')}`, 'accident'); return; }
    charge(d.price, 'fare'); go(d, d.price, false); return;
  }
  const mode = v.type === 'bus' ? 'bus' : 'louage';
  const tk = findTicket(mode, v.id, d.id);
  if (!tk) { openModal({ type: 'ticket', venue: v.id, preselect: d.id }); return; }
  useTicket(tk); go(d, tk.price, false);
}

// ---------------------------------------------------------------- mount venues near the player
export default function Venues() {
  const [near, setNear] = useState([]);
  const acc = useRef(9), last = useRef('');
  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current < 0.7) return;
    acc.current = 0;
    const p = ride.active ? ride : subject();
    const ids = VENUES.filter((v) => Math.abs(v.x - p.x) < 420 && Math.abs(v.z - p.z) < 420 && Math.hypot(v.x - p.x, v.z - p.z) < 420).map((v) => v.id);
    if (ids.join() !== last.current) { last.current = ids.join(); setNear(ids); }
  });
  return <group>{VENUES.filter((v) => near.includes(v.id)).map((v) => <Venue key={v.id} v={v} />)}</group>;
}
