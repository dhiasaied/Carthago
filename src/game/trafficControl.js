// Runtime of the road-control system: signal cycles, toll gates, police checkpoints & document
// inspection, roadworks closures, wrong-way detection, speed cameras and the violation system.
import { create } from 'zustand';
import { ROADS, closedEdges } from '../data/roads.js';
import {
  JUNCTIONS, signal, CROSSINGS, crossingSignal, TOLLS, CHECKPOINTS, RADARS, CLOSURE_SITES,
  nearestEdge, limitForEdge, onEdge,
} from '../data/trafficNet.js';
import { vehicle } from './vehicleState.js';
import { em } from './emergency.js';
import { useGame } from '../store/useGame.js';
import { L, DT, fmtDate } from '../i18n/core.js';
import { docName } from '../i18n/traffic.js';
import { tickRadars } from './fines.js';

export const tc = {
  t: 0, closures: [], accidentKeys: new Set(), nextRotate: 240,
  limit: 90, onEdge: null, wrong: 0, wrongWay: false,
  prevAlong: {}, minSpeed: {}, radarCd: {}, radarFlash: {}, lastViol: {},
  toll: null, insp: null, cp: null, cpCooldown: {}, officer: null,
};
export const useTraffic = create(() => ({
  limit: 90, wrongWay: false, toll: null, checkpoint: null, inspection: null, restriction: 0, signalAhead: null, route: null,
}));

// ---- game calendar & documents (1 km driven ~ 8 hours)
import { BASE_DATE, gameDay, checkPapers, resolveDoc, DOC_KEYS } from './papers.js';
export { BASE_DATE, gameDay };
export const dayToDate = (d) => fmtDate(new Date(BASE_DATE.getTime() + d * 86400000));
export const DOCS = {
  cin: { renew: 25, years: 10, fine: 30, get name() { return docName('cin'); } },
  insurance: { renew: 380, years: 1, fine: 250, get name() { return docName('insurance'); } },
  vt: { renew: 35, years: 1, fine: 120, get name() { return docName('vt'); } },
};
export function docStatus() {
  const d = useGame.getState().documents, today = gameDay();
  return Object.fromEntries(Object.keys(DOCS).map((k) => [k, { expires: d[k], valid: d[k] >= today, daysLeft: d[k] - today }]));
}

// ---- violations
const VIOL = {
  radar: { fine: 40, points: 1 },
  red: { fine: 60, points: 2 },
  stop: { fine: 30, points: 1 },
  wrongway: { fine: 100, points: 3 },
  evasion: { fine: 200, points: 4 },
  toll: { fine: 80, points: 2 },
};
export function violation(type, extra = {}) {
  const s = useGame.getState();
  if (!s.settings.trafficRules) return;
  if (tc.t - (tc.lastViol[type] || -99) < 8) return;
  tc.lastViol[type] = tc.t;
  const v = VIOL[type];
  let fine = v.fine + (extra.over ? Math.floor(extra.over / 10) * 20 : 0);
  // a first minor offence with a clean licence earns a warning instead of a fine
  const warning = (type === 'radar' || type === 'stop') && s.licencePoints >= 11 && !(s.violations || []).some((x) => x.type === type);
  if (warning) fine = 0;
  s.recordViolation({ type, fine, points: warning ? 0 : v.points + (extra.over > 30 ? 1 : 0), warning, at: Date.now(), detail: extra.detail || '' });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'violation', type } }));
}

// ---- payments with automatic debt for unpaid amounts (repaid from future earnings)
export function charge(amount, label) {
  const s = useGame.getState();
  const paid = Math.min(s.coins, amount);
  useGame.setState({ coins: Math.round((s.coins - paid) * 1000) / 1000, fineDebt: Math.round(((s.fineDebt || 0) + (amount - paid)) * 1000) / 1000 });
  return paid;
}

// ---- closures
function applyClosures() {
  [...closedEdges.keys()].forEach((k) => closedEdges.delete(k));
  tc.closures.forEach((i) => closedEdges.set(CLOSURE_SITES[i].key, 'roadworks'));
  tc.accidentKeys.forEach((k) => closedEdges.set(k, 'accident'));
  useGame.getState().refreshGps?.();
}
function initClosures() {
  const pool = CLOSURE_SITES.map((_, i) => i).sort(() => Math.random() - 0.5);
  tc.closures = pool.slice(0, Math.min(3, pool.length));
  applyClosures();
}

export function payToll() {
  const T = tc.toll;
  if (!T || T.paid) return;
  if (vehicle.kmh > 6 || T.along < -16) { useGame.getState().toast(L('Stop at the barrier', 'توقّف عند الحاجز'), L('Pull up to the booth to pay the toll', 'اقترب من الكشك لدفع المعلوم'), 'gps'); return; }
  const toll = TOLLS[T.id];
  charge(toll.price[0], toll.name);
  T.paid = true;
  toll.lanes[T.lane].openUntil = tc.t + 9; toll.lanes[T.lane].openBy = 'player';
  useGame.getState().toast(L(`${toll.name} · paid`, `${toll.ar} · تمّ الدفع`), L(`${toll.price[0]} DT · barrier open · have a good trip`, `${toll.price[0]} د.ت · الحاجز مفتوح · طريق السلامة`), 'gps');
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
  useTraffic.setState({ toll: { ...useTraffic.getState().toll, paid: true } });
}

// inspection outcome actions
// renew an expired document, get a duplicate of a missing one, or re-issue one that belongs to another vehicle
export function renewDoc(k) {
  const s = useGame.getState();
  const d = DOCS[k];
  const res = resolveDoc(k, (amount) => charge(amount, d.name));
  if (!res.ok) { s.toast(L('Not possible yet', 'غير ممكن بعد'), res.msg, 'accident'); return; }
  const exp = useGame.getState().documents[k];
  s.toast(L('Document issued', 'تمّ إصدار الوثيقة'), L(`${d.name} · valid until ${dayToDate(exp)}`, `${d.name} · صالحة إلى ${dayToDate(exp)}`), 'unlock');
  if (tc.insp) refreshInspection();
}
export function payInspectionFines() {
  if (!tc.insp || tc.insp.finesPaid) return;
  const total = tc.insp.fines.reduce((a, f) => a + f.amount, 0);
  if (total) {
    charge(total, 'fines');
    useGame.getState().recordViolation({ type: 'papers', fine: 0, points: 0, warning: false, at: Date.now(), paidAtCheckpoint: total });
  }
  tc.insp.finesPaid = true;
  refreshInspection();
}
function refreshInspection() {
  // each document is checked for presence, authenticity (seal + cross-references) and validity
  const res = checkPapers();
  const bad = DOC_KEYS.filter((k) => res[k].status !== 'valid');
  if (!tc.insp.fines) tc.insp.fines = bad.map((k) => ({ doc: k, amount: res[k].fine, status: res[k].status }));
  tc.insp.status = Object.fromEntries(DOC_KEYS.map((k) => [k, { ...res[k], valid: res[k].status === 'valid' }]));
  tc.insp.cleared = bad.length === 0 && (tc.insp.finesPaid || tc.insp.fines.length === 0);
  useTraffic.setState({ inspection: { ...tc.insp } });
}
export function finishInspection() {
  if (!tc.insp?.cleared) return;
  const cp = CHECKPOINTS.find((c) => c.gov === tc.insp.gov);
  cp.openUntil = tc.t + 12; cp.closed = false;
  tc.cpCooldown[cp.gov] = tc.t + 240;
  useGame.getState().toast(L('Inspection complete · have a good trip', 'انتهت المراقبة · طريق السلامة'), L(cp.name, cp.ar), 'gps');
  tc.insp = null;
  useTraffic.setState({ inspection: null, checkpoint: null });
}

// ---------------------------------------------------------------- per frame
let tSync = 0, tPts = 0;
export function tickTraffic(dt) {
  const st = useGame.getState();
  tc.t += dt;
  if (!tc.closures.length && CLOSURE_SITES.length) initClosures();
  const rules = st.settings.trafficRules;

  // roadworks rotate: one site re-opens, another closes (GPS recalculates the detour)
  if (tc.t > tc.nextRotate && CLOSURE_SITES.length > 3) {
    tc.nextRotate = tc.t + 240;
    const free = CLOSURE_SITES.map((_, i) => i).filter((i) => !tc.closures.includes(i));
    const out = tc.closures.shift();
    const inn = free[Math.floor(Math.random() * free.length)];
    tc.closures.push(inn);
    applyClosures();
    const c = CLOSURE_SITES[inn];
    st.toast(L('Roadworks · road closed', 'أشغال · الطريق مقطوعة'), L('A section is closed: follow the signed detour, the GPS has rerouted', 'جزء من الطريق مقطوع: اتبع التحويلة، وقد أعاد GPS حساب المسار'), 'accident');
    void out;
  }
  // accidents with police on scene close the road for routing
  const keys = new Set();
  em.hazards.forEach((h) => { if (h.control) { const ne = nearestEdge(h.x, h.z); if (ne && ne.dist < 14) keys.add(ROADS[ne.ri].key); } });
  if ([...keys].join() !== [...tc.accidentKeys].join()) { tc.accidentKeys = keys; applyClosures(); }

  // where is the player on the network?
  const ne = nearestEdge(vehicle.x, vehicle.z);
  const on = ne && ne.dist < 9 ? ne : null;
  tc.onEdge = on;
  tc.limit = on ? limitForEdge(on.ri, on.s) : tc.limit;
  const kmh = vehicle.kmh;
  const vx = vehicle.vx, vz = vehicle.vz;

  // ---- wrong-way on divided autoroutes
  tc.wrongWay = false;
  if (on && ROADS[on.ri].auto && kmh > 4 && !vehicle.carried) {
    const p = onEdge(on.ri, on.s);
    const lat = (vehicle.x - p.x) * -p.dz + (vehicle.z - p.z) * p.dx;
    const vdot = vx * p.dx + vz * p.dz;
    if ((lat > 0.6 && vdot < -1.5) || (lat < -0.6 && vdot > 1.5)) tc.wrongWay = true;
  }
  tc.wrong = tc.wrongWay ? tc.wrong + dt : 0;
  if (rules && tc.wrong > 2.5) { violation('wrongway'); tc.wrong = -25; }

  // ---- speed cameras: measured at the radar line against the posted limit, fine sent to the phone
  tickRadars(dt, rules);
  if (rules && !vehicle.carried) {
    // ---- red lights, crossings and STOP lines (crossing the line while moving towards the junction)
    const checkLine = (key, x, z, fx, fz, nx, nz, kind, state) => {
      const ax = vehicle.x - x, az = vehicle.z - z;
      const along = ax * fx + az * fz, lat = ax * nx + az * nz;
      if (Math.abs(along) > 30 || lat < -1 || lat > 8.5) { delete tc.prevAlong[key]; delete tc.minSpeed[key]; return; }
      if (along < 0 && along > -14) tc.minSpeed[key] = Math.min(tc.minSpeed[key] ?? 999, kmh);
      const prev = tc.prevAlong[key];
      tc.prevAlong[key] = along;
      if (prev === undefined || !(prev < 0 && along >= 0) || vx * fx + vz * fz <= 0) return;
      if (kind === 'stop') { if ((tc.minSpeed[key] ?? 0) > 6) violation('stop'); }
      else if (state === 'red' && kmh > 8) violation('red', { detail: kind === 'xwalk' ? L('at a pedestrian crossing', 'عند ممرّ المترجّلين') : L('at a junction', 'عند مفترق') });
      delete tc.minSpeed[key];
    };
    for (const j of JUNCTIONS) {
      if (Math.abs(j.x - vehicle.x) > 60 || Math.abs(j.z - vehicle.z) > 60) continue;
      for (const a of j.approaches) {
        if (j.type === 'roundabout' || (j.type === 'stop' && !a.stop)) continue;
        checkLine(`${j.node}:${a.ri}`, a.x, a.z, a.fx, a.fz, a.nx, a.nz, j.type === 'stop' ? 'stop' : 'light', j.type === 'lights' ? signal(j, a.group, tc.t) : null);
      }
    }
    for (const cw of CROSSINGS) {
      if (Math.abs(cw.x - vehicle.x) > 40 || Math.abs(cw.z - vehicle.z) > 40) continue;
      const s = crossingSignal(cw, tc.t);
      checkLine(`x${cw.node}+`, cw.x - cw.fx * 7, cw.z - cw.fz * 7, cw.fx, cw.fz, cw.nx, cw.nz, 'xwalk', s);
      checkLine(`x${cw.node}-`, cw.x + cw.fx * 7, cw.z + cw.fz * 7, -cw.fx, -cw.fz, -cw.nx, -cw.nz, 'xwalk', s);
    }
  }

  // ---- toll plazas
  let tollUi = null;
  for (const toll of TOLLS) {
    if (Math.hypot(toll.x - vehicle.x, toll.z - vehicle.z) > 70) continue;
    let best = null;
    toll.lanes.forEach((L, li) => {
      const ax = vehicle.x - L.gate.x, az = vehicle.z - L.gate.z;
      const along = ax * L.fx + az * L.fz, lat = ax * L.nx + az * L.nz;
      if (along > -40 && along < 10 && Math.abs(lat) < 3.2 && (vx * L.fx + vz * L.fz > -1)) if (!best || Math.abs(lat) < Math.abs(best.lat)) best = { li, along, lat };
    });
    if (!best) continue;
    const L = toll.lanes[best.li];
    if (!tc.toll || tc.toll.id !== toll.id || tc.toll.lane !== best.li) tc.toll = { id: toll.id, lane: best.li, paid: L.openUntil > tc.t && L.openBy === 'player' };
    tc.toll.along = best.along;
    if (best.along > 6) {
      if (!tc.toll.paid && rules) violation('toll'); // only possible by driving around the barrier
      tc.toll = null; continue;
    }
    tollUi = { id: toll.id, name: toll.name, ar: toll.ar, auto: toll.auto, price: toll.price, lane: best.li, paid: tc.toll.paid, canPay: kmh < 6 && best.along > -16, along: best.along };
    if (st.active?.status === 'running' && kmh < 3) st.active.startTime += dt * 1000; // the clock stops while paying
  }
  if (!tollUi) tc.toll = null;

  // ---- police checkpoints at governorate entrances
  let cpUi = null;
  for (const cp of CHECKPOINTS) {
    const ax = vehicle.x - cp.x, az = vehicle.z - cp.z;
    if (Math.abs(ax) > 140 || Math.abs(az) > 140) { if (cp.closed && !tc.insp) cp.closed = false; continue; }
    const along = ax * cp.fx + az * cp.fz, lat = ax * cp.nx + az * cp.nz;
    const inbound = vx * cp.fx + vz * cp.fz > -1;
    const cooling = (tc.cpCooldown[cp.gov] || 0) > tc.t;
    const busy = st.hero || vehicle.disabled || vehicle.carried;
    if (rules && !cooling && !busy && along > -85 && along < 1 && lat > -3 && lat < 10 && inbound) {
      cp.closed = true;
      cpUi = { gov: cp.gov, name: cp.name, ar: cp.ar, along, stopNow: along > -18 };
      if (!tc.insp && along > -17 && along < -1 && kmh < 3) {
        // the officer walks to the driver's window and asks for the papers
        tc.insp = { gov: cp.gov, t: 0, fines: null, finesPaid: false };
        refreshInspection();
        window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'whistle' } }));
      }
    } else if (rules && !cooling && cp.closed && along >= 3 && lat > -3 && lat < 14 && !tc.insp) {
      violation('evasion', { detail: cp.name });
      tc.cpCooldown[cp.gov] = tc.t + 240; cp.closed = false;
    } else if (!tc.insp || tc.insp.gov !== cp.gov) cp.closed = cp.closed && along < 1 && !cooling && rules && !busy;
    // officer choreography for the nearest checkpoint
    if (Math.hypot(ax, az) < 140) {
      const o = tc.officer && tc.officer.gov === cp.gov ? tc.officer : (tc.officer = { gov: cp.gov, x: cp.x - cp.fx * 9 + cp.nx * 6.5, z: cp.z - cp.fz * 9 + cp.nz * 6.5, h: cp.h + Math.PI, mode: 'stand', visible: true, k: 1 });
      let tx = cp.x - cp.fx * 9 + cp.nx * 6.5, tz = cp.z - cp.fz * 9 + cp.nz * 6.5, mode = cpUi ? 'wave' : 'stand', face = cp.h + Math.PI;
      if (tc.insp && tc.insp.gov === cp.gov) { tx = vehicle.x + cp.nx * 2.2 + cp.fx * 0.6; tz = vehicle.z + cp.nz * 2.2 + cp.fz * 0.6; mode = 'stand'; face = Math.atan2(vehicle.x - tx, vehicle.z - tz); }
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      if (d > 0.2) { const m = Math.min(d, 2.4 * dt); o.x += (dx / d) * m; o.z += (dz / d) * m; o.h = Math.atan2(dx, dz); o.mode = 'walk'; }
      else { o.mode = mode; o.h = face; }
    }
  }
  if (tc.insp) {
    // fast travel / reset away from the checkpoint ends the stop without consequences
    const icp = CHECKPOINTS.find((c) => c.gov === tc.insp.gov);
    if (Math.hypot(icp.x - vehicle.x, icp.z - vehicle.z) > 45) { icp.closed = false; tc.cpCooldown[icp.gov] = tc.t + 60; tc.insp = null; useTraffic.setState({ inspection: null, checkpoint: null }); }
  }
  if (tc.insp) {
    tc.insp.t += dt;
    if (st.active?.status === 'running') st.active.startTime += dt * 1000; // the clock stops during the inspection
  }
  for (const cp of CHECKPOINTS) cp.barrier += ((cp.closed && cp.openUntil < tc.t ? 0 : 1) - cp.barrier) * Math.min(1, dt * 3);
  for (const t of TOLLS) for (const L of t.lanes) L.open += ((L.openUntil > tc.t ? 1 : 0) - L.open) * Math.min(1, dt * 3);

  // licence points slowly come back with clean driving; restriction timer
  tPts += dt;
  if (tPts > 120) { tPts = 0; if (st.licencePoints < 12 && tc.t - Math.max(0, ...Object.values(tc.lastViol)) > 120) useGame.setState({ licencePoints: st.licencePoints + 1 }); }

  // ---- UI sync (4×/s)
  tSync += dt;
  if (tSync > 0.25) {
    tSync = 0;
    let sig = null;
    if (on) {
      for (const j of JUNCTIONS) {
        if (j.type !== 'lights') continue;
        for (const a of j.approaches) {
          const ax = vehicle.x - a.x, az = vehicle.z - a.z;
          const along = ax * a.fx + az * a.fz, lat = ax * a.nx + az * a.nz;
          if (along < 0 && along > -110 && lat > -1 && lat < 8.5 && vx * a.fx + vz * a.fz > 0) {
            const c = (((tc.t + j.offset) % 36) + 36) % 36;
            sig = { state: signal(j, a.group, tc.t), dist: -along, cycle: c };
          }
        }
      }
    }
    const restriction = Math.max(0, (st.restrictionUntil || 0) - Date.now()) / 1000;
    useTraffic.setState({ limit: tc.limit, wrongWay: tc.wrongWay, toll: tollUi, checkpoint: tc.insp ? null : cpUi, restriction, signalAhead: sig });
  }
}

// GPS helper: tolls and closures along a route polyline
export function routeControls(route) {
  if (!route) return null;
  const tolls = TOLLS.filter((t) => route.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 40));
  const cps = CHECKPOINTS.filter((c) => route.some(([x, z]) => Math.hypot(x - c.x, z - c.z) < 30));
  return { tolls, total: tolls.reduce((a, t) => a + t.price[0], 0), checkpoints: cps.length, closures: closedEdges.size };
}

// earnings repay outstanding fines automatically
let lastCoins = null;
useGame.subscribe((s) => {
  if (lastCoins !== null && s.coins > lastCoins && s.fineDebt > 0) {
    const pay = Math.min(s.fineDebt, s.coins - lastCoins);
    lastCoins = s.coins - pay;
    useGame.setState({ coins: Math.round((s.coins - pay) * 1000) / 1000, fineDebt: Math.round((s.fineDebt - pay) * 1000) / 1000 });
    return;
  }
  lastCoins = s.coins;
});
