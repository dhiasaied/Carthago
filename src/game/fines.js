// Automatic speed enforcement: fixed radars on every governorate's roads measure the player's car as it
// crosses the radar line, compare the speed with the limit posted at that spot (limitForEdge, the same
// value the signs show), and issue a fine that is delivered to the in-game phone, where it can be paid.
//
// One crossing = one detection: the radar triggers on the frame the car crosses its line, then that
// radar is muted for 20 s, and a fine is never recorded twice for the same radar within that window.
import { RADARS, limitForEdge } from '../data/trafficNet.js';
import { ROADS } from '../data/roads.js';
import { NAMES } from '../data/placeNames.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { PLACES } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { vehicle } from './vehicleState.js';
import { useGame } from '../store/useGame.js';
import { L, withLang } from '../i18n/core.js';

// ---- penalty rules (game configuration, modelled on the tiered system used in Tunisia; not legal advice)
export const RADAR_TOLERANCE = 5; // km/h measurement margin before a fine is issued
export const SPEED_PENALTIES = [
  { upTo: 20, fine: 40, points: 1 },
  { upTo: 30, fine: 60, points: 1 },
  { upTo: 40, fine: 100, points: 2 },
  { upTo: 50, fine: 150, points: 3 },
  { upTo: Infinity, fine: 250, points: 4 },
];
export function penaltyFor(limit, speed) {
  const excess = Math.max(0, Math.round(speed) - limit);
  if (excess <= RADAR_TOLERANCE) return null;
  const tier = SPEED_PENALTIES.find((t) => excess <= t.upTo);
  return { excess, fine: tier.fine, points: tier.points };
}

// where a radar is, in both languages (computed once)
const placeOf = (rd) => {
  const gi = GOVERNORATES.findIndex((g) => g.id === rd.gov), g = GOV_BY_ID[rd.gov];
  const near = PLACES[gi].reduce((b, p) => (!b || Math.hypot(p.x - rd.x, p.z - rd.z) < Math.hypot(b.x - rd.x, b.z - rd.z) ? p : b), null);
  const r = ROADS[rd.ri];
  const [a, b] = rd.dir > 0 ? [r.a, r.b] : [r.b, r.a];
  const road = r.auto ? [`Autoroute ${r.auto}`, `الطريق السيارة ${r.auto}`]
    : [`${NAMES[a]?.[1] || a} - ${NAMES[b]?.[1] || b} road`, `طريق ${NAMES[a]?.[0] || a} - ${NAMES[b]?.[0] || b}`];
  const nm = (lang) => (near ? withLang(lang, () => near.name) : '');
  return { en: `${near ? nm('en') + ', ' : ''}${g.en}`, ar: `${near ? nm('ar') + ' · ' : ''}${g.ar}`, road };
};
const PLACE = {};

export const plateOf = () => { const p = useGame.getState().papers; return p ? `${p.plate.num} تونس ${p.plate.series}` : ''; };

const prev = {}, mute = {};
let clock = 0;
export function tickRadars(dt, enabled) {
  clock += dt;
  for (const rd of RADARS) {
    const ax = vehicle.x - rd.x, az = vehicle.z - rd.z;
    if (Math.abs(ax) > 70 || Math.abs(az) > 70) { delete prev[rd.id]; continue; }
    const along = ax * rd.fx + az * rd.fz, lat = ax * rd.nx + az * rd.nz;
    const p = prev[rd.id];
    prev[rd.id] = along;
    if (p === undefined || !(p < 0 && along >= 0)) continue;                 // the frame the car crosses the line
    if (lat < -1.5 || lat > 9.5) continue;                                     // the carriageway this radar watches
    if ((vehicle.vx || 0) * rd.fx + (vehicle.vz || 0) * rd.fz <= 0.5) continue; // travelling in its direction
    if ((mute[rd.id] || 0) > clock || !enabled || vehicle.carried) continue;
    const limit = limitForEdge(rd.ri, rd.s);                                    // the posted limit at this spot
    const speed = Math.round(vehicle.kmh);
    const pen = penaltyFor(limit, speed);
    if (!pen) continue;
    mute[rd.id] = clock + 20;
    issueFine(rd, limit, speed, pen);
  }
}
export const radarFlashAt = (id) => mute[id] ? clock - (mute[id] - 20) : 99;

export function issueFine(rd, limit, speed, pen) {
  const s = useGame.getState();
  const now = Date.now();
  if ((s.fines || []).some((f) => f.radar === rd.id && now - f.at < 20000)) return null; // never twice for one detection
  PLACE[rd.id] ||= placeOf(rd);
  const pl = PLACE[rd.id];
  const p = s.papers;
  const car = s.car?.model || 'gt';
  const f = {
    id: `F${now.toString(36).toUpperCase()}${rd.id}`, kind: 'radar', radar: rd.id, at: now, gov: rd.gov,
    place: [pl.en, pl.ar], road: pl.road, limit, speed, excess: pen.excess, fine: pen.fine, points: pen.points,
    plate: plateOf(), model: car, owner: p ? [`${p.person.first[0]} ${p.person.surname[0]}`, `${p.person.first[1]} ${p.person.surname[1]}`] : null, paid: false,
  };
  const pts = Math.max(0, (s.licencePoints ?? 12) - pen.points);
  useGame.setState({
    fines: [f, ...(s.fines || [])].slice(0, 60), licencePoints: pts,
    phoneMsgs: [{ id: `m${f.id}`, kind: 'fine', fine: f.id, at: now, read: false }, ...(s.phoneMsgs || [])].slice(0, 60),
  });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'radar' } }));
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'sms' } }));
  window.dispatchEvent(new CustomEvent('carthago-phone', { detail: { fine: f } }));
  return f;
}

export function payFine(id) {
  const s = useGame.getState();
  const f = (s.fines || []).find((x) => x.id === id);
  if (!f || f.paid) return false;
  if (s.coins < f.fine) { s.toast(L('Payment declined', 'رُفضت العملية'), L(`Balance too low: ${f.fine} DT needed`, `الرصيد غير كافٍ: يلزم ${f.fine} د.ت`), 'accident'); return false; }
  useGame.setState({ coins: Math.round((s.coins - f.fine) * 1000) / 1000, fines: s.fines.map((x) => (x.id === id ? { ...x, paid: true, paidAt: Date.now() } : x)) });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
  return true;
}
export function payAllFines() {
  const s = useGame.getState();
  const due = (s.fines || []).filter((f) => !f.paid);
  const total = due.reduce((a, f) => a + f.fine, 0);
  if (!total) return false;
  if (s.coins < total) { s.toast(L('Payment declined', 'رُفضت العملية'), L(`Balance too low: ${total} DT needed`, `الرصيد غير كافٍ: يلزم ${total} د.ت`), 'accident'); return false; }
  const now = Date.now();
  useGame.setState({ coins: Math.round((s.coins - total) * 1000) / 1000, fines: s.fines.map((x) => (x.paid ? x : { ...x, paid: true, paidAt: now })) });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
  return true;
}
export const unpaidTotal = (fines) => (fines || []).filter((f) => !f.paid).reduce((a, f) => a + f.fine, 0);
