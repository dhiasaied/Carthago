// Accident detection -> severity -> dispatch -> on-scene work -> recovery -> garage.
// Plain JS state machine, ticked every frame by <Emergency/>; the 3D layer only renders what is here.
import { create } from 'zustand';
import { routeBetween, ROAD_NODES, ROADS } from '../data/roads.js';
import { vehicle, teleport } from './vehicleState.js';
import { PLACES, isLand, govIndexAt } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { useGame } from '../store/useGame.js';
import { collidersNear } from './world.js';
import { L, bi, withLang } from '../i18n/core.js';

export const SEVERITY = {
  minor: { label: 'Minor', ar: 'بسيط', color: '#f2c14e' },
  moderate: { label: 'Moderate', ar: 'متوسط', color: '#ff7b00' },
  serious: { label: 'Serious', ar: 'خطير', color: '#e70013' },
};
export const UNIT_INFO = {
  police: { label: 'Police', ar: 'الشرطة', icon: 'police' },
  ambulance: { label: 'Ambulance · SAMU 190', ar: 'إسعاف', icon: 'ambulance' },
  tow: { label: 'Recovery truck', ar: 'إغاثة الطريق', icon: 'tow' },
  service: { label: 'Roadside assistance', ar: 'مساعدة على الطريق', icon: 'service' },
  civil: { label: 'Other driver', ar: 'سائق', icon: 'civil' },
};
export const STATE_LABEL = {
  enroute: 'En route', onscene: 'On scene', working: 'Working', leaving: 'Leaving', done: 'Done', parked: 'At garage',
};
const STATE_AR = { enroute: 'في الطريق', onscene: 'في المكان', working: 'في العمل', leaving: 'يغادر', done: 'انتهى', parked: 'في المرآب' };
Object.keys(STATE_LABEL).forEach((k) => bi(STATE_LABEL, k, STATE_LABEL[k], STATE_AR[k]));
Object.values(SEVERITY).forEach((s) => bi(s, 'name', s.label, s.ar));
Object.values(UNIT_INFO).forEach((u) => bi(u, 'name', u.label, u.ar === 'إسعاف' ? 'إسعاف SAMU 190' : u.ar));

// UI-facing summary (updated only on state changes, not per frame)
export const useEm = create(() => ({ list: [], garage: null, follow: true, timeScale: 1, version: 0 }));

export const em = {
  incidents: [], units: [], wrecks: [], patients: [], cones: [], debris: [], smoke: [], garages: [], hazards: [],
  injured: new Set(),
  skids: { list: new Array(600), i: 0, dirty: false },
  time: 0, cooldownUntil: 0, npcCooldownUntil: 90, nextId: 1, focus: null, shake: 0,
};

const rnd = (a, b) => a + Math.random() * (b - a);
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

// ---------------------------------------------------------------- geometry helpers
function roadDirAt(x, z) {
  let best = Infinity, dir = null;
  for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) { best = d; dir = Math.atan2(dx, dz); }
  }
  return { h: dir ?? 0, dist: best };
}
function placeInfo(x, z) {
  const gi = isLand(x, z) ? govIndexAt(x, z) : vehicle.govIndex;
  const g = GOVERNORATES[gi];
  let near = null, nd = Infinity;
  PLACES[gi].forEach((p) => { const d = Math.hypot(p.x - x, p.z - z); if (d < nd) { nd = d; near = p; } });
  const o = { govId: g.id };
  const name = (lang) => withLang(lang, () => (near ? (nd < 80 ? near.name : L(`near ${near.name}`, `قرب ${near.name}`)) : g.name));
  bi(o, 'place', name('en'), name('ar'));
  bi(o, 'gov', g.en, g.ar);
  return o;
}
function stations(x, z) {
  return Object.entries(ROAD_NODES).map(([k, [nx, nz]]) => ({ k, x: nx, z: nz, d: Math.hypot(nx - x, nz - z) })).sort((a, b) => a.d - b.d);
}
function pathFrom(x0, z0, x1, z1) {
  const pts = routeBetween([x0, z0], [x1, z1]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
function sampleP(p, s) {
  s = Math.max(0, Math.min(p.len, s));
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < s) i++;
  const a = p.pts[i - 1], b = p.pts[i];
  const seg = p.cum[i] - p.cum[i - 1] || 1, t = (s - p.cum[i - 1]) / seg;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

// is there room for a vehicle of radius `clr` here? (land, no buildings / trees / other units / wrecks)
function free(x, z, clr = 3.2, ignore = null) {
  if (!isLand(x, z)) return false;
  for (const c of collidersNear(x, z)) if (Math.hypot(c.x - x, c.z - z) < c.r + clr) return false;
  for (const u of em.units) if (u !== ignore && Math.hypot(u.slot?.x - x, u.slot?.z - z) < clr + 3) return false;
  for (const w of em.wrecks) if (w !== ignore && !w.carriedBy && Math.hypot(w.x - x, w.z - z) < clr + 2.4) return false;
  return true;
}
// nearest free spot around a preferred position (rings outward), keeping the preferred heading if possible
function freeSpot(pref, cx, cz, clr = 3.2) {
  if (free(pref.x, pref.z, clr)) return pref;
  for (let r = 8; r <= 48; r += 5) {
    let best = null, bd = Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!free(x, z, clr)) continue;
      const d = Math.hypot(x - pref.x, z - pref.z);
      if (d < bd) { bd = d; best = { x, z, h: Math.atan2(cx - x, cz - z) }; }
    }
    if (best) return best;
  }
  return pref;
}

// ---------------------------------------------------------------- effects
export function addSkid(x, z, h, w = 0.32) {
  const s = em.skids;
  s.list[s.i] = { x, z, h, w, t: em.time };
  s.i = (s.i + 1) % s.list.length;
  s.dirty = true;
}
function spawnDebris(inc, x, z, color, n) {
  const cols = [color, color, '#111214', '#2b2f36', '#bfe3f5', '#ffffff', '#e2e2e2', '#ff2a2a'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = rnd(2, 9);
    em.debris.push({ inc, x, z, y: 0.6, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(1.5, 4.5), r: rnd(0, 6), vr: rnd(-8, 8), s: rnd(0.12, 0.45), c: cols[i % cols.length], rest: false });
  }
}

// ---------------------------------------------------------------- reporting
export function reportCollision(o) {
  const st = useGame.getState();
  if (!st.settings.accidents) return;
  const impact = o.impact || 0;
  const player = o.source !== 'npc';
  if (player) {
    // damage always accumulates; the emergency call is made once per crash
    vehicle.damage = Math.min(1, (vehicle.damage || 0) + Math.max(0, impact - 4) / 55 + (o.kind === 'ped' ? 0.05 : 0));
    em.shake = Math.min(1, em.shake + impact / 25);
    if (o.kind === 'ped') em.injured.add(o.ped.id);
    if (em.incidents.some((i) => i.player && i.status !== 'cleared') || em.time < em.cooldownUntil) {
      if (o.kind === 'ped') attachPatientToActive(o);
      return;
    }
  } else if (em.time < em.npcCooldownUntil) return;

  let severity = null;
  if (o.kind === 'ped') severity = 'serious';
  else if (impact >= 26) severity = 'serious';
  else if (impact >= 16 || o.kind === 'npcpair') severity = 'moderate';
  else if (impact >= 11) severity = 'minor';
  if (!severity) return;

  const x = o.x ?? vehicle.x, z = o.z ?? vehicle.z;
  const road = roadDirAt(x, z);
  const inc = {
    id: em.nextId++, x, z, h: road.dist < 30 ? road.h : vehicle.heading, severity, kind: o.kind, player,
    status: 'active', t0: em.time, units: [], wrecks: [], patient: null, log: [],
    roadside: severity === 'minor' && player && o.kind !== 'vehicle', policeOnly: severity === 'minor' && (o.kind === 'vehicle' || !player),
  };
  { const pi = placeInfo(x, z); Object.defineProperties(inc, Object.getOwnPropertyDescriptors(pi)); }
  em.incidents.push(inc);
  if (player) em.cooldownUntil = em.time + 12; else em.npcCooldownUntil = em.time + 150;

  // vehicles involved
  if (player) {
    const w = { id: em.nextId++, kind: 'player', x: vehicle.x, z: vehicle.z, h: vehicle.heading, y: 0, color: '#c8001a', damage: vehicle.damage, inc: inc.id, carriedBy: null };
    inc.wrecks.push(w); em.wrecks.push(w);
    if (severity !== 'minor' || inc.roadside) {
      vehicle.disabled = true;
      vehicle.vx *= 0.2; vehicle.vz *= 0.2;
      if (st.active && severity !== 'minor') st.failMission('accident');
    }
    if (severity === 'minor') vehicle.damage = Math.max(vehicle.damage, 0.18);
    else vehicle.damage = Math.max(vehicle.damage, severity === 'serious' ? 0.75 : 0.5);
  }
  (o.npcs || (o.npc ? [o.npc] : [])).forEach((c, k) => {
    c.active = false; // leaves AI traffic: it is now a crashed car at the scene
    const w = { id: em.nextId++, kind: 'npc', x: c.x, z: c.z, h: c.h + rnd(-0.5, 0.5), y: 0, color: c.color || '#e8e8e8', carType: c.type, damage: severity === 'minor' ? 0.3 : 0.7, inc: inc.id, carriedBy: null, drivable: severity === 'minor' || k === 1 };
    inc.wrecks.push(w); em.wrecks.push(w);
  });
  if (o.kind === 'ped') {
    const p = { id: o.ped.id, inc: inc.id, x: o.ped.x + Math.sin(vehicle.heading) * 2.5, z: o.ped.z + Math.cos(vehicle.heading) * 2.5, h: vehicle.heading + Math.PI / 2, color: o.ped.color || '#2b3a55', state: 'down', stretcher: null };
    inc.patient = p; em.patients.push(p);
  }

  // scene effects
  const dmgColor = player ? '#c8001a' : (o.npc?.color || '#e8e8e8');
  spawnDebris(inc.id, x, z, dmgColor, severity === 'minor' ? 14 : severity === 'moderate' ? 30 : 44);
  if (severity !== 'minor') em.smoke.push({ inc: inc.id, x, z, y: 1, rate: severity === 'serious' ? 14 : 7, until: em.time + 70 });
  for (let k = 0; k < 6; k++) addSkid(x - Math.sin(inc.h) * (k * 1.4 + 2), z - Math.cos(inc.h) * (k * 1.4 + 2), inc.h, 0.4);

  // dispatch: minor -> police OR roadside; moderate -> police + recovery; serious -> all three
  if (inc.roadside) dispatch(inc, 'service');
  else {
    dispatch(inc, 'police');
    if (!inc.policeOnly) inc.wrecks.filter((w) => !w.drivable).slice(0, 2).forEach((w) => dispatch(inc, 'tow', w));
    if (severity === 'serious') dispatch(inc, 'ambulance');
  }
  em.hazards.push({ inc: inc.id, x, z, h: inc.h, r: 28 });
  log(inc, withLang('en', () => `${SEVERITY[severity].label} accident reported at ${inc.place}, ${inc.gov}`), withLang('ar', () => `حادث ${SEVERITY[severity].ar} في ${inc.place}، ${inc.gov}`));
  if (player) useEm.setState({ follow: severity !== 'minor' || inc.roadside });
  st.toast(L(`${SEVERITY[severity].label} accident`, `حادث ${SEVERITY[severity].ar}`), L(`Emergency services dispatched · ${inc.place}`, `أُرسلت فرق الطوارئ · ${inc.place}`), 'accident');
  window.dispatchEvent(new CustomEvent('carthago-crash', { detail: { severity, impact } }));
  sync();
}

function attachPatientToActive(o) {
  const inc = em.incidents.find((i) => i.player && i.status !== 'cleared');
  if (!inc || inc.patient) return;
  const p = { id: o.ped.id, inc: inc.id, x: o.ped.x, z: o.ped.z, h: vehicle.heading + Math.PI / 2, color: o.ped.color, state: 'down' };
  inc.patient = p; em.patients.push(p);
  if (!inc.units.some((u) => em.units.find((x) => x.id === u && x.type === 'ambulance'))) { inc.severity = 'serious'; dispatch(inc, 'ambulance'); }
  sync();
}

// every log line is kept in both languages and shown in the active one
function log(inc, en, ar) { inc.log.unshift({ t: em.time, en, ar: ar ?? en }); inc.log.length = Math.min(inc.log.length, 6); }
const unitName = (t, lang) => withLang(lang, () => UNIT_INFO[t].name);

// ---------------------------------------------------------------- dispatch
function slotFor(inc, type, wreck) {
  const fx = Math.sin(inc.h), fz = Math.cos(inc.h), rx = -fz, rz = fx;
  const w = inc.wrecks.find((x) => x.kind === 'player') || inc.wrecks[0];
  if (type === 'police') return freeSpot({ x: inc.x - fx * 22 + rx * 2.6, z: inc.z - fz * 22 + rz * 2.6, h: inc.h }, inc.x, inc.z);
  if (type === 'ambulance') return freeSpot({ x: inc.x + fx * 16 + rx * 3, z: inc.z + fz * 16 + rz * 3, h: inc.h }, inc.x, inc.z, 3.6);
  if (type === 'service') return freeSpot({ x: inc.x + fx * 11 + rx * 2.6, z: inc.z + fz * 11 + rz * 2.6, h: inc.h }, inc.x, inc.z, 3.6);
  // tow truck parks in line with the wreck, flatbed towards it: in front if there is room (car loads nose first),
  // otherwise behind (car is winched up backwards), otherwise the nearest open spot facing away from the car
  const tw = wreck || inc.wrecks.find((x) => !x.drivable) || w;
  const wf = { x: Math.sin(tw.h), z: Math.cos(tw.h) };
  const front = { x: tw.x + wf.x * 8.2, z: tw.z + wf.z * 8.2, h: tw.h, loadDir: 0 };
  if (free(front.x, front.z, 3.4, tw) && free(tw.x + wf.x * 4.5, tw.z + wf.z * 4.5, 1.6, tw)) return front;
  const back = { x: tw.x - wf.x * 8.2, z: tw.z - wf.z * 8.2, h: tw.h + Math.PI, loadDir: Math.PI };
  if (free(back.x, back.z, 3.4, tw) && free(tw.x - wf.x * 4.5, tw.z - wf.z * 4.5, 1.6, tw)) return back;
  const sp = freeSpot(front, tw.x, tw.z, 3.6);
  return { x: sp.x, z: sp.z, h: Math.atan2(sp.x - tw.x, sp.z - tw.z), loadDir: 0 };
}

function dispatch(inc, type, wreck) {
  const slot = slotFor(inc, type, wreck);
  const st = stations(inc.x, inc.z);
  const used = em.units.filter((u) => u.inc === inc.id).map((u) => u.station);
  let pick = st.find((n) => n.d > 260 && n.d < 1300 && !used.includes(n.k)) || st.find((n) => n.d > 120 && !used.includes(n.k)) || st[st.length - 1];
  // the recovery truck comes from the private garage nearest the scene
  const garage = garageFor(inc);
  if (type === 'tow' || type === 'service') {
    const far = st.find((n) => n.d > 200 && !used.includes(n.k));
    pick = Math.hypot(garage.x - inc.x, garage.z - inc.z) > 160 ? { k: 'garage', x: garage.x, z: garage.z } : far || pick;
  }
  const path = pathFrom(pick.x, pick.z, slot.x, slot.z);
  const p0 = sampleP(path, 0);
  const u = {
    id: em.nextId++, type, inc: inc.id, station: pick.k, home: { x: pick.x, z: pick.z }, slot, path, s: 0,
    x: p0.x, z: p0.z, h: p0.h, speed: 0, cruise: type === 'tow' || type === 'service' ? 22 : 30,
    state: 'enroute', phase: '', t: 0, siren: type !== 'tow' && type !== 'service', lights: true, beacon: type === 'tow' || type === 'service',
    crew: [], bed: 0, bedSlide: 0, cargo: null, assigned: wreck || null, doors: 0, travelled: 0, cones: [],
  };
  const ncrew = type === 'ambulance' ? 2 : 1;
  for (let k = 0; k < ncrew; k++) u.crew.push({ x: u.x, z: u.z, h: u.h, mode: 'in', visible: false, k });
  em.units.push(u); inc.units.push(u.id);
  log(inc, `${unitName(type, 'en')} dispatched`, `أُرسلت ${unitName(type, 'ar')}`);
}

function garageFor(inc) {
  if (inc.garage) return inc.garage;
  const st = stations(inc.x, inc.z);
  const n = st.find((s) => s.d > 60) || st[0];
  // garage sits beside the road at the town entrance
  const rd = roadDirAt(n.x, n.z);
  const rx = -Math.cos(rd.h), rz = Math.sin(rd.h);
  let g = { x: n.x + rx * 20, z: n.z + rz * 20, h: rd.h + Math.PI / 2, node: n.k };
  if (!isLand(g.x, g.z)) g = { x: n.x - rx * 20, z: n.z - rz * 20, h: rd.h - Math.PI / 2, node: n.k };
  const existing = em.garages.find((x) => Math.hypot(x.x - g.x, x.z - g.z) < 30);
  inc.garage = existing || g;
  if (!existing) em.garages.push(g);
  return inc.garage;
}

// ---------------------------------------------------------------- per-frame
function drive(u, dt) {
  const remain = u.path.len - u.s;
  let target = Math.min(u.cruise, 3 + remain * 0.55);
  // yield to the player and to other units ahead on the way in (not in the final approach)
  if (remain > 25) {
    const fx = Math.sin(u.h), fz = Math.cos(u.h);
    const blockers = [...(vehicle.disabled || vehicle.carried ? [] : [{ x: vehicle.x, z: vehicle.z }]), ...em.units.filter((o) => o !== u && (o.state === 'enroute' || o.state === 'leaving'))];
    for (const b of blockers) {
      const ax = b.x - u.x, az = b.z - u.z;
      const ahead = ax * fx + az * fz, side = Math.abs(ax * fz - az * fx);
      if (ahead > 0 && ahead < 11 && side < 2.6) target = 0;
    }
  }
  u.speed += (target - u.speed) * Math.min(1, dt * (target < u.speed ? 3 : 1.2));
  u.s = Math.min(u.path.len, u.s + u.speed * dt);
  u.travelled += u.speed * dt;
  const p = sampleP(u.path, u.s);
  u.x = p.x; u.z = p.z;
  u.h = angLerp(u.h, p.h, Math.min(1, dt * 4));
  return u.s >= u.path.len - 0.05;
}

function walk(c, tx, tz, dt, speed = 1.7) {
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
  if (d < 0.15) { c.mode = c.mode === 'walk' ? 'stand' : c.mode; return true; }
  const s = Math.min(d, speed * dt);
  c.x += (dx / d) * s; c.z += (dz / d) * s; c.h = Math.atan2(dx, dz); c.mode = 'walk';
  return false;
}
const local = (u, ox, oz) => ({ x: u.x + Math.cos(u.h) * ox + Math.sin(u.h) * oz, z: u.z - Math.sin(u.h) * ox + Math.cos(u.h) * oz });

function leave(u, inc, dest) {
  const d = dest || u.home;
  u.path = pathFrom(u.x, u.z, d.x, d.z); u.s = 0; u.state = 'leaving'; u.speed = 0;
  u.crew.forEach((c) => { c.visible = false; c.mode = 'in'; });
  if (inc) log(inc, `${unitName(u.type, 'en')} leaving the scene`, `${unitName(u.type, 'ar')} تغادر المكان`);
  sync();
}

function work(u, inc, dt) {
  u.t += dt;
  const T = u.t;
  if (u.type === 'police') {
    const c = u.crew[0];
    if (u.phase === '') { u.phase = 'cones'; c.visible = true; const d = local(u, 1.3, 0.5); c.x = d.x; c.z = d.z; u.siren = false; log(inc, 'Police on scene: securing the area', 'الشرطة في المكان: تأمين المنطقة'); sync(); }
    if (u.phase === 'cones') {
      // a taper of cones upstream and a few downstream, laid one by one
      const n = Math.floor(T / 0.9);
      while (u.cones.length < Math.min(7, n)) {
        const k = u.cones.length;
        const fx = Math.sin(inc.h), fz = Math.cos(inc.h), rx = -fz, rz = fx;
        const along = k < 5 ? -30 - k * 3.5 + 0 : 14 + (k - 5) * 4;
        const lat = k < 5 ? 5.2 - k * 1.1 : 1.2;
        const cone = { inc: inc.id, x: inc.x + fx * along + rx * lat, z: inc.z + fz * along + rz * lat, born: em.time, gone: null };
        if (!free(cone.x, cone.z, 0.4)) cone.gone = em.time - 1; // no room: skipped
        u.cones.push(cone); em.cones.push(cone);
      }
      const tgt = u.cones[u.cones.length - 1] || c;
      walk(c, tgt.x + 0.8, tgt.z + 0.8, dt, 2.4);
      if (u.cones.length >= 7 && T > 7) {
        u.phase = 'secure'; u.t = 0;
        hazardFor(inc).control = true;
        log(inc, inc.policeOnly ? 'Police taking statements and filing the report' : 'Perimeter set: traffic is being directed around the scene', inc.policeOnly ? 'الشرطة تأخذ الأقوال وتحرّر المحضر' : 'تمّ تطويق المكان: يُوجَّه المرور حول الحادث');
        sync();
      }
    } else if (u.phase === 'secure') {
      // officer directs traffic from the upstream side
      const fx = Math.sin(inc.h), fz = Math.cos(inc.h);
      if (walk(c, inc.x - fx * 18 - fz * 0.5, inc.z - fz * 18 + fx * 0.5, dt)) { c.mode = 'wave'; c.h = inc.h + Math.PI; }
      if (T > 12 && !inc.reportDone) {
        inc.reportDone = true;
        // report filed: drivable cars continue on their own; after a minor bump the player is free to go
        inc.wrecks.filter((w) => w.kind === 'npc' && (inc.policeOnly || w.drivable)).forEach((w) => civilDepart(w, inc));
        if (inc.policeOnly && inc.player) {
          vehicle.disabled = false;
          inc.wrecks = inc.wrecks.filter((w) => w.kind !== 'player');
          em.wrecks = em.wrecks.filter((w) => !(w.kind === 'player' && w.inc === inc.id));
          useEm.setState({ follow: false });
          log(inc, 'Report filed. You are free to continue', 'حُرّر المحضر. يمكنك المواصلة');
        }
        sync();
      }
      if (sceneClear(inc) && T > 4) { u.phase = 'pickup'; u.t = 0; log(inc, 'Scene cleared: police collecting cones', 'أُخلي المكان: الشرطة تجمع المخاريط'); sync(); }
    } else if (u.phase === 'pickup') {
      const remaining = u.cones.filter((k) => !k.gone);
      if (remaining.length) {
        const k = remaining[remaining.length - 1];
        if (walk(c, k.x + 0.6, k.z + 0.6, dt, 2.6)) k.gone = em.time;
      } else {
        const d = local(u, 1.3, 0.5);
        if (walk(c, d.x, d.z, dt, 2.6)) { hazardFor(inc).control = false; leave(u, inc); }
      }
    }
  } else if (u.type === 'ambulance') {
    const [a, b] = u.crew;
    const rear = local(u, 0, -3.6);
    const p = inc.patient;
    if (u.phase === '') { u.phase = 'out'; u.siren = false; a.visible = b.visible = true; a.x = rear.x - 0.6; a.z = rear.z; b.x = rear.x + 0.6; b.z = rear.z; log(inc, p ? 'Paramedics attending the injured pedestrian' : 'Paramedics checking the drivers', p ? 'المسعفون يعتنون بالمترجّل المصاب' : 'المسعفون يفحصون السائقين'); sync(); }
    u.doors = Math.min(1, u.doors + dt * (u.phase === 'leave' ? -1.5 : 1.5));
    const target = p || inc.wrecks[0] || inc;
    if (u.phase === 'out') {
      const ok1 = walk(a, target.x - 0.9, target.z, dt), ok2 = walk(b, target.x + 0.9, target.z + 0.4, dt);
      if (ok1 && ok2) { u.phase = 'treat'; u.t = 0; a.mode = b.mode = 'kneel'; a.h = b.h = Math.atan2(target.x - a.x, target.z - a.z); if (p) p.state = 'treated'; }
    } else if (u.phase === 'treat') {
      if (T > 7) {
        if (p) { u.phase = 'stretcher'; u.t = 0; p.stretcher = { x: rear.x, z: rear.z, h: u.h, y: 0 }; log(inc, 'Patient stabilised and placed on a stretcher', 'استقرّت حالة المصاب ووُضع على النقّالة'); sync(); }
        else { u.phase = 'back'; log(inc, 'Drivers checked: no injuries', 'تمّ فحص السائقين: لا إصابات'); sync(); }
      }
    } else if (u.phase === 'stretcher') {
      // stretcher wheeled from the ambulance to the patient
      const s = p.stretcher;
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
      if (d > 0.2) { const m = Math.min(d, 1.4 * dt); s.x += (dx / d) * m; s.z += (dz / d) * m; s.h = Math.atan2(dx, dz); walk(a, s.x - 0.9, s.z, dt, 3); walk(b, s.x + 0.9, s.z, dt, 3); }
      else if (u.t > 1) { p.state = 'onstretcher'; u.phase = 'carry'; u.t = 0; }
    } else if (u.phase === 'carry') {
      const s = p.stretcher;
      const dx = rear.x - s.x, dz = rear.z - s.z, d = Math.hypot(dx, dz);
      if (d > 0.25) { const m = Math.min(d, 1.3 * dt); s.x += (dx / d) * m; s.z += (dz / d) * m; s.h = Math.atan2(-dx, -dz); p.x = s.x; p.z = s.z; walk(a, s.x - 0.9, s.z, dt, 3); walk(b, s.x + 0.9, s.z, dt, 3); a.mode = b.mode = 'carry'; }
      else { u.phase = 'load'; u.t = 0; }
    } else if (u.phase === 'load') {
      const s = p.stretcher;
      const inside = local(u, 0, -1.2);
      s.x += (inside.x - s.x) * Math.min(1, dt * 1.2); s.z += (inside.z - s.z) * Math.min(1, dt * 1.2); s.y = Math.min(0.55, s.y + dt * 0.6);
      p.x = s.x; p.z = s.z;
      if (u.t > 2.5) { p.state = 'loaded'; u.phase = 'back'; u.t = 0; log(inc, 'Patient loaded: transporting to hospital', 'نُقل المصاب: في الطريق إلى المستشفى'); sync(); }
    } else if (u.phase === 'back') {
      const d1 = local(u, -1.4, 2.2), d2 = local(u, 1.4, 2.2);
      const ok = walk(a, d1.x, d1.z, dt, 2.2) & walk(b, d2.x, d2.z, dt, 2.2);
      if (ok) { u.phase = 'leave'; u.siren = !!p; const hosp = stations(inc.x, inc.z).find((n) => n.d > 400) || u.home; leave(u, inc, hosp); }
    }
  } else if (u.type === 'tow') {
    const c = u.crew[0];
    const w = u.cargo || u.assigned || inc.wrecks.find((x) => !x.drivable && !x.carriedBy);
    if (u.phase === '') {
      if (!w) { leave(u, inc); return; }
      const pol = em.units.find((o) => o.inc === inc.id && o.type === 'police');
      const amb = em.units.find((o) => o.inc === inc.id && o.type === 'ambulance');
      const waitPolice = pol && !(pol.phase === 'secure' || pol.state === 'leaving');
      const waitMedics = amb && (amb.state === 'enroute' || (amb.state === 'working' && ['', 'out', 'treat'].includes(amb.phase) && !inc.patient));
      if (waitPolice || waitMedics) { if (!u.waitLogged) { u.waitLogged = true; log(inc, 'Recovery truck waiting for the scene to be secured', 'شاحنة الجرّ تنتظر تأمين المكان'); sync(); } return; }
      u.cargo = w; w.carriedBy = u.id; w.start = { x: w.x, z: w.z, h: w.h };
      u.loadDir = u.slot.loadDir || 0;
      u.phase = 'tilt'; u.t = 0; c.visible = true; const d = local(u, 1.5, -1); c.x = d.x; c.z = d.z;
      log(inc, 'Recovery truck positioning, lowering the flatbed', 'شاحنة الجرّ تتموضع وتُنزل المنصّة'); sync();
    }
    const bedRear = local(u, 0, -7.2), bedTop = local(u, 0, -2.4);
    if (u.phase === 'tilt') {
      u.bed = Math.min(1, u.t / 2.5); u.bedSlide = u.bed;
      walk(c, local(u, 1.6, -5).x, local(u, 1.6, -5).z, dt);
      if (u.t > 2.6) { u.phase = 'winch'; u.t = 0; log(inc, 'Winching the damaged car onto the flatbed', 'سحب السيارة المتضرّرة على المنصّة'); sync(); }
    } else if (u.phase === 'winch') {
      // pulled straight to the ramp, then up the tilted bed
      const k = Math.min(1, u.t / 7);
      const k1 = Math.min(1, k / 0.45), k2 = Math.max(0, (k - 0.45) / 0.55);
      const ramp = { x: bedRear.x, z: bedRear.z };
      const sx = w.start.x + (ramp.x - w.start.x) * k1, sz = w.start.z + (ramp.z - w.start.z) * k1;
      w.x = sx + (bedTop.x - ramp.x) * k2; w.z = sz + (bedTop.z - ramp.z) * k2;
      w.h = angLerp(w.start.h, u.h + (u.loadDir || 0), Math.min(1, k1 * 1.4));
      w.y = k2 * 1.35; w.pitch = -0.22 * (1 - k2 * 0.3);
      if (u.t > 7.2) { u.phase = 'level'; u.t = 0; }
    } else if (u.phase === 'level') {
      u.bed = 1 - Math.min(1, u.t / 2.5); u.bedSlide = u.bed;
      w.pitch = -0.22 * u.bed; w.y = 1.35;
      if (u.t > 2.6) { u.phase = 'strap'; u.t = 0; }
    } else if (u.phase === 'strap') {
      walk(c, local(u, -1.6, -3).x, local(u, -1.6, -3).z, dt);
      if (u.t > 2.2) {
        u.phase = 'tow'; c.visible = false; u.beacon = true;
        log(inc, 'Car secured: transporting to the garage', 'السيارة مثبّتة: في الطريق إلى المرآب');
        const g = garageFor(inc);
        leave(u, inc, { x: g.x + Math.sin(g.h) * 14, z: g.z + Math.cos(g.h) * 14 });
        u.towing = true;
      }
    }
  } else if (u.type === 'service') {
    const c = u.crew[0];
    const w = inc.wrecks.find((x) => x.kind === 'player');
    if (u.phase === '') { u.phase = 'walk'; c.visible = true; const d = local(u, 1.5, 0); c.x = d.x; c.z = d.z; log(inc, 'Roadside mechanic on scene', 'الميكانيكي في المكان'); sync(); }
    if (u.phase === 'walk') {
      const tx = vehicle.x + Math.sin(vehicle.heading) * 2.8, tz = vehicle.z + Math.cos(vehicle.heading) * 2.8;
      if (walk(c, tx, tz, dt)) { u.phase = 'fix'; u.t = 0; c.mode = 'kneel'; c.h = vehicle.heading + Math.PI; log(inc, 'Mechanic repairing the car on the spot', 'الميكانيكي يصلح السيارة في عين المكان'); sync(); }
    } else if (u.phase === 'fix') {
      if (u.t > 8) {
        vehicle.damage = Math.max(0, vehicle.damage - 0.35);
        vehicle.disabled = false;
        const fee = 60;
        const s = useGame.getState();
        useGame.setState({ coins: Math.max(0, s.coins - fee) });
        s.toast(L('Roadside repair', 'إصلاح على الطريق'), L(`Car running again · ${fee} DT charged`, `السيارة تعمل من جديد · خُصم ${fee} د.ت`), 'gps');
        if (w) { em.wrecks = em.wrecks.filter((x) => x !== w); inc.wrecks = inc.wrecks.filter((x) => x !== w); }
        useEm.setState({ follow: false });
        u.phase = 'back'; c.mode = 'walk';
      }
    } else if (u.phase === 'back') {
      const d = local(u, 1.5, 0);
      if (walk(c, d.x, d.z, dt)) leave(u, inc);
    }
  }
}

function civilDepart(w, inc) {
  // the other driver continues their journey under their own power
  em.wrecks = em.wrecks.filter((x) => x !== w); inc.wrecks = inc.wrecks.filter((x) => x !== w);
  const st = stations(w.x, w.z).find((n) => n.d > 300);
  const u = { id: em.nextId++, type: 'civil', inc: inc.id, home: st, path: pathFrom(w.x, w.z, st.x, st.z), s: 0, x: w.x, z: w.z, h: w.h, speed: 0, cruise: 16, state: 'leaving', phase: '', t: 0, crew: [], color: w.color, carType: w.carType, hazard: true, travelled: 0 };
  em.units.push(u); inc.units.push(u.id);
  log(inc, 'The other driver continues after the report', 'السائق الآخر يواصل بعد المحضر');
}

function hazardFor(inc) { return em.hazards.find((h) => h.inc === inc.id) || {}; }

function sceneClear(inc) {
  const wrecksLeft = inc.wrecks.filter((w) => !w.atGarage && (!w.carriedBy || em.units.find((u) => u.id === w.carriedBy)?.state === 'working'));
  const patientLeft = inc.patient && inc.patient.state !== 'loaded';
  const othersBusy = em.units.some((u) => u.inc === inc.id && u.type !== 'police' && (u.state === 'enroute' || u.state === 'working' || u.state === 'onscene'));
  if (inc.policeOnly) return inc.reportDone && !wrecksLeft.filter((w) => w.kind === 'npc').length && !othersBusy;
  return !wrecksLeft.length && !patientLeft && !othersBusy;
}

export function tick(rawDt) {
  const dt = rawDt * (useEm.getState().timeScale || 1);
  em.time += dt;
  em.shake = Math.max(0, em.shake - rawDt * 1.8);
  for (const u of em.units) {
    const inc = em.incidents.find((i) => i.id === u.inc);
    if (u.state === 'enroute') {
      if (drive(u, dt)) { u.state = 'working'; u.speed = 0; u.t = 0; u.phase = ''; if (inc) log(inc, `${unitName(u.type, 'en')} arrived on scene`, `${unitName(u.type, 'ar')} وصلت إلى المكان`); sync(); }
    } else if (u.state === 'working' && inc) work(u, inc, dt);
    else if (u.state === 'leaving') {
      const arrived = drive(u, dt);
      if (u.towing && u.cargo) {
        // the damaged car rides on the flatbed
        const top = local(u, 0, -2.4);
        u.cargo.x = top.x; u.cargo.z = top.z; u.cargo.h = u.h + (u.loadDir || 0); u.cargo.y = 1.35; u.cargo.pitch = 0;
      }
      if (arrived) {
        if (u.towing) { u.state = 'unload'; u.t = 0; }
        else u.state = 'done';
        sync();
      } else if (u.type !== 'tow' && u.travelled > 60 && Math.hypot(u.x - vehicle.x, u.z - vehicle.z) > 900) { u.state = 'done'; sync(); }
    } else if (u.state === 'unload') unload(u, dt);
    else if (u.state === 'parked' && Math.hypot(u.x - vehicle.x, u.z - vehicle.z) > 900) u.state = 'done';
  }
  // patients ride with the stretcher; debris settles
  for (const d of em.debris) {
    if (d.rest) continue;
    d.vy -= 9.8 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt; d.r += d.vr * dt;
    if (d.y < 0.05) { d.y = 0.05; d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; d.vr *= 0.5; if (Math.abs(d.vy) < 0.5) d.rest = true; }
  }
  // incident lifecycle
  for (const inc of em.incidents) {
    if (inc.status === 'active' && sceneClear(inc)) {
      const pol = em.units.find((u) => u.inc === inc.id && u.type === 'police');
      if (!pol || pol.state === 'leaving' || pol.state === 'done') {
        inc.status = 'cleared'; inc.clearedAt = em.time;
        em.debris = em.debris.filter((d) => d.inc !== inc.id);
        em.smoke = em.smoke.filter((s) => s.inc !== inc.id);
        em.hazards = em.hazards.filter((h) => h.inc !== inc.id);
        em.cones = em.cones.filter((c) => c.inc !== inc.id);
        log(inc, 'Road clear: traffic back to normal', 'الطريق سالكة: عادت حركة المرور إلى طبيعتها');
        sync();
      }
    }
  }
  em.units = em.units.filter((u) => u.state !== 'done' || em.incidents.find((i) => i.id === u.inc && i.status === 'active'));
  em.incidents = em.incidents.filter((i) => i.status !== 'cleared' || em.time - i.clearedAt < 12);
  em.smoke = em.smoke.filter((s) => s.until > em.time);
  // camera focus
  const pi = em.incidents.find((i) => i.player && i.status === 'active');
  const towU = em.units.find((u) => u.cargo?.kind === 'player' && (u.state === 'leaving' || u.state === 'unload' || u.state === 'working'));
  em.focus = towU ? { x: towU.x, z: towU.z } : pi ? { x: pi.x, z: pi.z } : null;
  // the player's car follows the flatbed while it is being recovered
  const pw = em.wrecks.find((w) => w.kind === 'player');
  if (pw && pw.carriedBy) vehicle.carried = { x: pw.x, z: pw.z, h: pw.h, y: pw.y || 0, pitch: pw.pitch || 0 };
  else if (pw && !pw.carriedBy) { pw.x = vehicle.x; pw.z = vehicle.z; pw.h = vehicle.heading; }
}

function unload(u, dt) {
  u.t += dt;
  const w = u.cargo;
  const inc = em.incidents.find((i) => i.id === u.inc);
  const g = inc?.garage || em.garages[0];
  if (u.t < 2.5) { u.bed = u.t / 2.5; u.bedSlide = u.bed; w.pitch = -0.22 * u.bed; return; }
  if (u.t < 7.5) {
    const k = (u.t - 2.5) / 5;
    // each delivered car gets its own bay inside the garage
    g.bays = g.bays || {};
    if (g.bays[w.id] === undefined) g.bays[w.id] = Object.keys(g.bays).length;
    const bay = (g.bays[w.id] % 3) - (w.kind === 'player' ? 0 : 0);
    const off = [0, -4.2, 4.2][bay];
    const drop = { x: g.x - Math.sin(g.h) * 2 + Math.cos(g.h) * off, z: g.z - Math.cos(g.h) * 2 - Math.sin(g.h) * off };
    const top = local(u, 0, -2.4);
    w.x = top.x + (drop.x - top.x) * k; w.z = top.z + (drop.z - top.z) * k; w.y = 1.35 * (1 - k); w.pitch = -0.22 * (1 - k);
    return;
  }
  if (u.t < 10) { u.bed = 1 - (u.t - 7.5) / 2.5; u.bedSlide = u.bed; w.y = 0; w.pitch = 0; return; }
  // delivered: the car is now inside the garage
  w.carriedBy = null; w.atGarage = true; u.cargo = null; u.towing = false;
  if (inc) log(inc, 'Car delivered to the garage', 'سُلّمت السيارة إلى المرآب');
  if (w.kind === 'player') {
    vehicle.carried = null;
    teleport(w.x, w.z, w.h);
    const d = vehicle.damage;
    const costs = {
      bodywork: Math.round(d * 900), lights: d > 0.35 ? 160 : 0, mechanics: Math.round(d * 500), towing: 150,
    };
    useEm.setState({ garage: { costs, total: Object.values(costs).reduce((a, b) => a + b, 0), gov: GOVERNORATES[govIndexAt(g.x, g.z)]?.id, damage: d, wreckId: w.id } });
  } else {
    // NPC car stays parked in the garage yard
    w.parked = true;
  }
  u.state = 'parked';
  u.t = 0;
  sync();
}

export function payRepair() {
  const gs = useEm.getState().garage;
  if (!gs) return;
  const s = useGame.getState();
  const paid = Math.min(s.coins, gs.total);
  useGame.setState({ coins: s.coins - paid });
  vehicle.damage = 0; vehicle.disabled = false; vehicle.carried = null;
  em.wrecks = em.wrecks.filter((w) => w.id !== gs.wreckId);
  em.incidents.forEach((i) => { i.wrecks = i.wrecks.filter((w) => w.id !== gs.wreckId); });
  // roll out of the garage onto the road
  const g = em.garages.find((x) => Math.hypot(x.x - vehicle.x, x.z - vehicle.z) < 40) || { x: vehicle.x, z: vehicle.z, h: vehicle.heading };
  teleport(g.x + Math.sin(g.h) * 9, g.z + Math.cos(g.h) * 9, g.h);
  useEm.setState({ garage: null, follow: false });
  s.toast(L('Car repaired', 'تمّ إصلاح السيارة'), paid < gs.total ? L(`Paid ${paid} DT · insurance covered ${gs.total - paid} DT`, `دُفع ${paid} د.ت · غطّى التأمين ${gs.total - paid} د.ت`) : L(`Paid ${paid} DT · ready to drive`, `دُفع ${paid} د.ت · جاهزة للقيادة`), 'unlock');
  sync();
}

export function declineAssistance(id) {
  const inc = em.incidents.find((i) => i.id === id);
  if (!inc || inc.severity !== 'minor') return;
  vehicle.disabled = false;
  inc.wrecks = inc.wrecks.filter((w) => w.kind !== 'player');
  em.wrecks = em.wrecks.filter((w) => !(w.kind === 'player' && w.inc === id));
  em.units.filter((u) => u.inc === id && u.type === 'service').forEach((u) => leave(u, inc));
  useEm.setState({ follow: false });
  log(inc, 'Assistance declined: you continue driving', 'رُفضت المساعدة: تواصل القيادة');
  sync();
}

// NPC vs NPC (a distracted driver rear-ends another car)
export function reportNpcCrash(a, b) {
  reportCollision({ source: 'npc', kind: 'npcpair', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, impact: 18, npcs: [a, b] });
}

export function sync() {
  const list = em.incidents.map((i) => ({
    id: i.id, severity: i.severity, inc: i, status: i.status, player: i.player, kind: i.kind,
    patient: !!i.patient, roadside: i.roadside, log: i.log.slice(0, 3),
    units: i.units.map((uid) => em.units.find((u) => u.id === uid)).filter(Boolean).map((u) => ({ id: u.id, type: u.type, state: u.state, phase: u.phase })),
  }));
  useEm.setState((s) => ({ list, version: s.version + 1 }));
}

export function unitEta(id) {
  const u = em.units.find((x) => x.id === id);
  if (!u || u.state !== 'enroute') return null;
  return (u.path.len - u.s) / Math.max(8, u.cruise * 0.85) / (useEm.getState().timeScale || 1);
}
