// Dev-only visual QA helpers (never bundled into production: imported behind import.meta.env.DEV).
import { vehicle } from './game/vehicleState.js';
import { useGame } from './store/useGame.js';
import { LANDMARKS } from './three/landmarks.js';

const pump = (n) => { const st = window.__r3f; let t = performance.now(); for (let i = 0; i < n; i++) { t += 16.7; st.advance(t); } };

window.__shot = async (n) => {
  const { gl, scene, camera } = window.__r3f;
  gl.setSize(1280, 720, false); camera.aspect = 1280 / 720; camera.updateProjectionMatrix();
  gl.render(scene, camera);
  const d = gl.domElement.toDataURL('image/jpeg', 0.85);
  await fetch('/__shot?n=' + n, { method: 'POST', body: d });
  return n;
};
// Look at a landmark from a given distance / height / angle.
window.__view = async (id, dist = 90, height = 30, ang = 0, tod = 'day', lookY = 6, name) => {
  const S = useGame.getState();
  S.setHero(false); S.closePanel(); S.setSetting('timeOfDay', tod);
  const L = LANDMARKS.find((l) => l.id === id);
  S.fastTravel(L.x + 3, L.z + 3, 0);
  window.__freeCam = true; pump(40);
  const cam = window.__r3f.camera;
  cam.position.set(L.x + Math.sin(ang) * dist, height, L.z + Math.cos(ang) * dist);
  cam.fov = 55; cam.lookAt(L.x, lookY, L.z);
  pump(4);
  return window.__shot(name || id.replace(':', '_'));
};
// Chase-camera view while driving along a road from a node.
window.__drive = async (x, z, h, secs = 4, tod = 'day', name = 'drive') => {
  const S = useGame.getState();
  S.setHero(false); S.closePanel(); S.setSetting('timeOfDay', tod); S.setSetting('camera', 'chase');
  window.__freeCam = false;
  S.fastTravel(x, z, h);
  pump(60);
  window.__carthago.input.up = 1; pump(Math.round(secs * 60)); window.__carthago.input.up = 0; pump(10);
  return window.__shot(name);
};
window.__vehicle = vehicle;
import { em, useEm } from './game/emergency.js';
window.__em = em; window.__useEm = useEm;
// advance simulation N seconds in 1/30 s steps (works while the pane is hidden)
window.__run = (secs) => { const st = window.__r3f; let t = performance.now(); const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { t += 33.3; st.advance(t); } };
window.__summary = () => JSON.stringify({ inc: em.incidents.map((i) => ({ id: i.id, sev: i.severity, st: i.status, kind: i.kind, log: i.log[0]?.msg })), units: em.units.map((u) => `${u.type}:${u.state}/${u.phase}`), dmg: +(vehicle.damage || 0).toFixed(2), dis: !!vehicle.disabled, carried: !!vehicle.carried, garage: !!useEm.getState().garage });
import { tick as emTick } from './game/emergency.js';
// logic-only fast-forward of the emergency simulation (no rendering), then one rendered frame
window.__simEm = (secs) => { for (let i = 0, n = Math.round(secs * 30); i < n; i++) emTick(1 / 30); window.__run(0.1); };
import { peds as _peds, traffic as _traffic } from './game/traffic.js';
import { reportNpcCrash as _npcCrash, reportCollision as _report } from './game/emergency.js';
window.__peds = _peds; window.__traffic = _traffic; window.__npcCrash = _npcCrash; window.__report = _report;
window.__emShot = async (name, tx, tz, dist = 28, height = 12, ang = 0.8) => {
  window.__freeCam = true;
  const cam = window.__r3f.camera;
  cam.position.set(tx + Math.sin(ang) * dist, height, tz + Math.cos(ang) * dist); cam.fov = 50; cam.lookAt(tx, 1, tz);
  window.__run(0.1);
  const r = await window.__shot(name);
  window.__freeCam = false;
  return r;
};
window.__emReset = () => {
  for (const k of ['incidents', 'units', 'wrecks', 'patients', 'cones', 'debris', 'smoke', 'hazards']) em[k].length = 0;
  em.cooldownUntil = 0; em.npcCooldownUntil = 0;
  Object.assign(vehicle, { disabled: false, carried: null, damage: 0, spin: 0 });
  useEm.setState({ garage: null, list: [] });
};
import { MONUMENT_SITES as _SITES } from './data/monumentSites.js';
import { mon as _mon, endCinematic as _endCine } from './game/monuments.js';
window.__mon = _mon;
// Contact sheet of all 24 monuments (6×4 tiles), saved to .shots/<name>.jpg
window.__monSheet = async (name = 'monuments', tod = 'golden', list = _SITES.map((s) => s.gov)) => {
  const S = useGame.getState(); S.setHero(false); S.closePanel(); S.setSetting('timeOfDay', tod);
  const TW = 480, TH = 300, cols = 6, rows = Math.ceil(list.length / cols);
  const sheet = document.createElement('canvas'); sheet.width = TW * cols; sheet.height = TH * rows;
  const sx = sheet.getContext('2d');
  const { gl, scene, camera } = window.__r3f;
  for (let i = 0; i < list.length; i++) {
    const s = _SITES.find((q) => q.gov === list[i]);
    S.fastTravel(s.road.x, s.road.z, 0);
    _mon.armed[s.gov] = false; _endCine();
    window.__freeCam = true;
    await new Promise((r) => setTimeout(r, 1000)); window.__run(0.3); await new Promise((r) => setTimeout(r, 400)); window.__run(0.2);
    const a = s.h + 0.55;
    camera.position.set(s.x + Math.sin(a) * 27, 10, s.z + Math.cos(a) * 27); camera.fov = 50; camera.lookAt(s.x, 8, s.z);
    gl.setSize(TW * 2, TH * 2, false); camera.aspect = TW / TH; camera.updateProjectionMatrix();
    gl.render(scene, camera);
    sx.drawImage(gl.domElement, (i % cols) * TW, Math.floor(i / cols) * TH, TW, TH);
    sx.fillStyle = 'rgba(0,0,0,.6)'; sx.fillRect((i % cols) * TW, Math.floor(i / cols) * TH, TW, 26);
    sx.fillStyle = '#fff'; sx.font = '700 18px sans-serif'; sx.fillText(s.gov, (i % cols) * TW + 8, Math.floor(i / cols) * TH + 19);
  }
  window.__freeCam = false;
  await fetch('/__shot?n=' + name, { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.85) });
  return name;
};
// ---- road-control QA
import * as _tcm from './game/trafficControl.js';
import * as _tnet from './data/trafficNet.js';
import { closedEdges as _closed, ROADS as _ROADS } from './data/roads.js';
window.__tc = _tcm; window.__tnet = _tnet; window.__closed = _closed; window.__ROADS = _ROADS;
// place the camera at a world point looking at a target
window.__look = (x, z, tx, tz, y = 14, ty = 2) => { window.__freeCam = true; const c = window.__r3f.camera; c.position.set(x, y, z); c.lookAt(tx, ty, tz); };
window.__endCine = _endCine; window.__quiet = () => { _SITES.forEach((s) => (_mon.armed[s.gov] = false)); _endCine(); };
// ---- collision stress test: ram buildings head-on at high speed in every governorate
import { LANDMARKS as _LMS } from './three/landmarks.js';
window.__wallTest = (count = 40, speed = 80, seed = 1) => {
  const S = useGame.getState(); S.setHero(false); S.closePanel(); S.setSetting('accidents', false);
  let r = seed; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const inside = (q) => {
    const cs = Math.cos(q.ry), sn = Math.sin(q.ry), dx = vehicle.x - q.x, dz = vehicle.z - q.z;
    return Math.abs(dx * cs - dz * sn) < q.w / 2 - 0.05 && Math.abs(dx * sn + dz * cs) < q.d / 2 - 0.05;
  };
  const res = { tests: 0, penetrations: 0, minGap: Infinity, govs: new Set(), fails: [] };
  const pool = _LMS.filter((l) => l.blds.some((q) => !(q.y > 0)));
  for (let k = 0; k < count; k++) {
    const l = pool[Math.floor(rnd() * pool.length)];
    const blds = l.blds.filter((q) => !(q.y > 0));
    const q = blds[Math.floor(rnd() * blds.length)];
    const a = rnd() * Math.PI * 2, R = 30;
    const sx = q.x + Math.sin(a) * R, sz = q.z + Math.cos(a) * R;
    const h = Math.atan2(q.x - sx, q.z - sz);
    S.fastTravel(sx, sz, h); window.__run(0.05);
    vehicle.x = sx; vehicle.z = sz; vehicle.heading = h; vehicle.vx = Math.sin(h) * speed; vehicle.vz = Math.cos(h) * speed;
    window.__carthago.input.up = 1;
    let bad = false;
    let culprit = null, startIn = l.blds.some((b) => !(b.y > 0) && inside(b));
    for (let i = 0; i < 20; i++) { window.__run(0.05); for (const b of l.blds) if (!(b.y > 0) && inside(b)) { bad = true; culprit = b; } }
    if (bad) {
      const col = l.colliders.find((c) => c.grp === culprit.grp && c.box && Math.hypot(c.x - culprit.x, c.z - culprit.z) < 0.5);
      res.detail = { id: l.id, startIn, target: q === culprit, b: [culprit.w, culprit.d, culprit.h, +culprit.ry.toFixed(2)], col: col ? [col.hw, col.hd, +col.ry.toFixed(2)] : null, car: [vehicle.x, vehicle.z], bx: [culprit.x, culprit.z], kmh: vehicle.kmh };
    }
    window.__carthago.input.up = 0;
    res.tests++; res.govs.add(l.gov);
    if (bad) { res.penetrations++; res.fails.push(`${l.id}`); }
  }
  S.setSetting('accidents', true);
  return JSON.stringify({ ...res, govs: res.govs.size });
};
// ---- world structure QA in the browser: window.__worldReport() -> per-governorate counts
import { worldReport as _worldReport } from './three/worldQA.js';
window.__worldReport = () => _worldReport(_LMS);
// ---- everyday Tunisia QA: venues, walking, rides
import { VENUES as _VEN, toWorld as _vw } from './data/venues.js';
import { walker as _walker, toggleFoot as _toggleFoot, interact as _interact, useFoot as _useFoot, interactables as _inter } from './game/onfoot.js';
import { ride as _ride } from './game/rides.js';
import { useVenue as _useVenue } from './game/venueState.js';
window.__venues = _VEN; window.__walker = _walker; window.__ride = _ride; window.__useFoot = _useFoot; window.__inter = _inter; window.__useVenue = _useVenue;
window.__toggleFoot = _toggleFoot; window.__interact = _interact;
// drive to just in front of a venue (on its road) and stop
window.__goVenue = (id) => {
  const v = _VEN.find((x) => x.id === id) || _VEN.find((x) => x.id.startsWith(id));
  const S = useGame.getState(); S.setHero(false); S.closePanel();
  const [x, z] = _vw(v, 0, v.d / 2 + 4);
  S.fastTravel(x, z, v.h + Math.PI / 2); window.__run(0.2);
  vehicle.x = x; vehicle.z = z; vehicle.heading = v.h + Math.PI / 2; vehicle.vx = vehicle.vz = 0; window.__run(0.2);
  return v;
};
// put the walker at a local point of a venue
window.__walkTo = (id, lx, lz, face = Math.PI) => {
  const v = _VEN.find((x) => x.id === id);
  const [x, z] = _vw(v, lx, lz);
  Object.assign(_walker, { x, z, h: v.h + face, active: true, visible: true, hidden: false });
  _useFoot.setState({ active: true });
  window.__run(0.3);
  return [x, z];
};
