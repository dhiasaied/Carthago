// Petrol-station services: refuelling at a numbered dispenser, automatic and manual car wash, vacuum,
// tyre inflation at the air station, oil change (vidange), and the cashier with a TPE card terminal.
import { create } from 'zustand';
import { vehicle } from './vehicleState.js';
import { walker } from './onfoot.js';
import { useGame } from '../store/useGame.js';
import { L } from '../i18n/core.js';
import { care, saveCare, engineOf, FUELS } from './carcare.js';
import { FUEL_LAYOUT, toWorld } from '../data/venues.js';

export const FLOW = 1.1;                       // litres per second at the nozzle
export const AMOUNTS = [10, 20, 30, 50, 100];  // preset amounts in TND
export const useFuel = create(() => ({ pump: null, wash: null, job: null, receipt: null }));
const sound = (kind) => window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind } }));
const round3 = (v) => Math.round(v * 1000) / 1000;

// where is the player's car in the station's frame?
export function carLocal(v) {
  const dx = vehicle.x - v.x, dz = vehicle.z - v.z, c = Math.cos(v.h), s = Math.sin(v.h);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
const parked = () => (vehicle.kmh || 0) < 2;
const car = () => useGame.getState().car?.model || 'wallys_iris';
export function carAtPump(v, n, side) {
  const p = FUEL_LAYOUT.pumps.find((q) => q.n === n), c = carLocal(v);
  return Math.abs(c.x - p.x) < 3.2 && Math.abs(c.z - (p.z + side * 2.7)) < 1.8;
}
export const inRect = (c, b, pad = 0) => Math.abs(c.x - b.x) < b.w / 2 - 0.6 + pad && Math.abs(c.z - b.z) < b.d / 2 - 0.4 + pad;

// ---- refuelling
export function openPump(v, n, side) {
  const st = useGame.getState();
  if (!carAtPump(v, n, side)) { st.toast(L(`Pump ${n}`, `المضخة ${n}`), L('Park your car beside this pump first, then get out (F)', 'اركن سيارتك بجانب هذه المضخة أوّلاً ثمّ انزل (F)'), 'gps'); return; }
  useFuel.setState({ pump: { venue: v.id, n, side, grade: null, target: null, litres: 0, total: 0, active: false, done: false, paid: false, method: null } });
}
export function setGrade(k) { const p = useFuel.getState().pump; if (p && !p.active && !p.done) useFuel.setState({ pump: { ...p, grade: k } }); sound('pump'); }
export function setTarget(t) { const p = useFuel.getState().pump; if (p && !p.active && !p.done) useFuel.setState({ pump: { ...p, target: t } }); sound('pump'); }
export function compatible(k) { return FUELS[k].fam === engineOf(car()).fuel; }
export function fullCost(k) { const eng = engineOf(car()); return round3(Math.max(0, eng.tank - care.fuel) * FUELS[k].price); }
export function startPump() {
  const p = useFuel.getState().pump, st = useGame.getState();
  if (!p || !p.grade || !p.target) return;
  if (!compatible(p.grade)) { st.toast(L('Wrong fuel', 'وقود غير مناسب'), L(`This ${engineOf(car()).fuel === 'diesel' ? 'diesel' : 'petrol'} engine cannot take ${FUELS[p.grade].en}`, `هذا المحرّك لا يقبل ${FUELS[p.grade].ar}`), 'accident'); return; }
  const need = p.target === 'full' ? fullCost(p.grade) : p.target;
  if (st.coins < need) { st.toast(L('Not enough dinars', 'لا يكفي رصيدك'), L(`${need.toFixed(3)} TND needed`, `يلزم ${need.toFixed(3)} د.ت`), 'accident'); return; }
  if (care.fuel >= engineOf(car()).tank - 0.2) { st.toast(L('Tank already full', 'الخزّان ممتلئ'), '', 'gps'); return; }
  useFuel.setState({ pump: { ...p, active: true } }); sound('pump');
}
export function stopPump() { const p = useFuel.getState().pump; if (p?.active) { useFuel.setState({ pump: { ...p, active: false, done: true } }); sound('pump'); } }
let flowT = 0;
export function tickFuel(dt) {
  const S = useFuel.getState();
  const p = S.pump;
  if (p && p.active) {
    const eng = engineOf(car()), price = FUELS[p.grade].price;
    const cap = p.target === 'full' ? Infinity : p.target / price;
    const room = eng.tank - care.fuel;
    const step = Math.min(FLOW * dt, cap - p.litres, room);
    const litres = p.litres + Math.max(0, step);
    care.fuel = Math.min(eng.tank, care.fuel + Math.max(0, step)); vehicle.fuel = care.fuel;
    const total = round3(p.target !== 'full' && litres >= cap - 1e-6 ? p.target : litres * price);
    const finished = step <= 1e-6 || litres >= cap - 1e-6 || care.fuel >= eng.tank - 1e-3;
    useFuel.setState({ pump: { ...p, litres, total, active: !finished, done: finished } });
    if (finished) { sound('pump'); saveCare(); }
    flowT += dt; if (flowT > 0.45 && !finished) { flowT = 0; sound('flow'); }
  }
  // timed jobs: wash, manual wash, vacuum, air, vidange
  const j = S.job;
  if (j && !j.done) {
    const t = j.t + dt;
    if (t >= j.dur) { finishJob(j); useFuel.setState({ job: { ...j, t: j.dur, done: true } }); }
    else {
      useFuel.setState({ job: { ...j, t } });
      j.snd = (j.snd || 0) + dt;
      if (j.snd > 0.6) { j.snd = 0; sound(j.kind === 'air' ? 'air' : j.kind === 'oil' ? 'pump' : 'wash'); }
    }
  }
}
export function payPump(method) {
  const p = useFuel.getState().pump, st = useGame.getState();
  if (!p || !p.done || p.paid) return;
  if (st.coins < p.total) { st.toast(L('Payment declined', 'رُفضت العملية'), L(`${p.total.toFixed(3)} TND`, `${p.total.toFixed(3)} د.ت`), 'accident'); return; }
  useGame.setState({ coins: round3(st.coins - p.total) });
  sound('toll');
  const no = Math.floor(10000 + Math.random() * 89999);
  useFuel.setState({ pump: { ...p, paid: true, method }, receipt: { kind: 'fuel', venue: p.venue, pump: p.n, grade: p.grade, litres: p.litres, total: p.total, method, no, at: Date.now() } });
  st.toast(L(`Paid ${p.total.toFixed(3)} TND`, `تمّ دفع ${p.total.toFixed(3)} د.ت`), L(`${p.litres.toFixed(2)} L ${FUELS[p.grade].en} · ${method === 'card' ? 'card (TPE)' : 'cash'}`, `${p.litres.toFixed(2)} ل ${FUELS[p.grade].ar} · ${method === 'card' ? 'بطاقة' : 'نقداً'}`), 'unlock');
}
export const closePump = () => {
  const p = useFuel.getState().pump;
  if (p?.active) stopPump();
  const q = useFuel.getState().pump;
  if (q && q.litres > 0 && !q.paid) { payPump('card'); }             // never drive off without paying: the TPE charges what was dispensed
  useFuel.setState({ pump: null });
};

// ---- services
export const SERVICES = {
  wash_express: { kind: 'wash', price: 8, dur: 10, en: 'Express wash', ar: 'غسل سريع', d: ['Water, brushes, dry', 'ماء وفرش وتجفيف'] },
  wash_full: { kind: 'wash', price: 14, dur: 16, en: 'Complete wash with foam and wax', ar: 'غسل كامل بالرغوة والشمع', d: ['Pre-soak, foam, brushes, wax, dry', 'نقع ورغوة وفرش وشمع وتجفيف'] },
  manual: { kind: 'manual', price: 4, dur: 8, en: 'Jet wash (8 s token)', ar: 'غسل بالضغط (قطعة 8 ث)', d: ['High-pressure water lance', 'رشّاش ماء بالضغط العالي'] },
  vacuum: { kind: 'vacuum', price: 2, dur: 6, en: 'Vacuum cleaner', ar: 'مكنسة كهربائية', d: ['Seats and floor mats', 'المقاعد والسجّاد'] },
  air: { kind: 'air', price: 0.5, dur: 5, en: 'Tyre inflation', ar: 'نفخ العجلات', d: ['Calibrator sets all four tyres', 'جهاز المعايرة يضبط العجلات الأربع'] },
  oil_basic: { kind: 'oil', price: 65, dur: 8, en: 'Oil change: oil and oil filter', ar: 'فيدانج: زيت ومصفاة الزيت', d: ['5W-40 oil, new filter', 'زيت 5W-40 ومصفاة جديدة'] },
  oil_full: { kind: 'oil', price: 110, dur: 10, en: 'Full oil change and service', ar: 'فيدانج كامل وصيانة', d: ['Oil, oil, air and fuel filters, coolant top-up, check', 'زيت ومصافي الزيت والهواء والوقود وسائل التبريد وفحص'] },
};
export function serviceReady(v, kind) {
  const c = carLocal(v), F = FUEL_LAYOUT;
  if (!parked()) return L('Stop the car first', 'أوقف السيارة أوّلاً');
  if (kind === 'wash' && !inRect(c, F.wash)) return L('Drive the car into the wash bay, then get out', 'أدخل السيارة إلى حجرة الغسل ثمّ انزل');
  if (kind === 'manual' && !inRect(c, F.manual)) return L('Drive the car into the jet-wash bay', 'أدخل السيارة إلى حجرة الغسل اليدوي');
  if (kind === 'oil' && !inRect(c, F.oil)) return L('Drive the car onto the lift in the oil-change bay', 'ضع السيارة على الرافعة في حجرة الفيدانج');
  if (kind === 'air' && Math.hypot(c.x - F.air.x, c.z - F.air.z) > 7) return L('Park the car next to the air station', 'اركن السيارة بجانب محطة الهواء');
  if (kind === 'vacuum' && Math.min(...F.vacuum.map(([x, z]) => Math.hypot(c.x - x, c.z - z))) > 6) return L('Park the car next to a vacuum post', 'اركن السيارة بجانب عمود المكنسة');
  return null;
}
export function startService(v, key) {
  const S = SERVICES[key], st = useGame.getState();
  const why = serviceReady(v, S.kind);
  if (why) { st.toast(L(S.en, S.ar), why, 'gps'); return false; }
  if (st.coins < S.price) { st.toast(L('Not enough dinars', 'لا يكفي رصيدك'), `${S.price} DT`, 'accident'); return false; }
  useGame.setState({ coins: round3(st.coins - S.price) });
  sound('toll');
  useFuel.setState({ job: { key, kind: S.kind, venue: v.id, t: 0, dur: S.dur, done: false, from: { tyres: [...care.tyres], dirt: care.dirt, oil: care.oil } } });
  return true;
}
function finishJob(j) {
  const eng = engineOf(car()), st = useGame.getState();
  if (j.kind === 'wash') care.dirt = 0;
  if (j.kind === 'manual') care.dirt = Math.min(care.dirt, 0.08);
  if (j.kind === 'air') care.tyres = [eng.psi, eng.psi, eng.psi, eng.psi];
  if (j.kind === 'oil') { care.oil = 1; vehicle.damage = Math.max(0, (vehicle.damage || 0) - (j.key === 'oil_full' ? 0.25 : 0.12)); }
  saveCare();
  const S = SERVICES[j.key];
  st.toast(L(`${S.en} · done`, `${S.ar} · تمّ`), j.kind === 'air' ? L(`All four tyres at ${eng.psi.toFixed(1)} bar`, `العجلات الأربع على ${eng.psi.toFixed(1)} بار`) : j.kind === 'oil' ? L('Engine oil and filter changed', 'تمّ تغيير زيت المحرّك والمصفاة') : L('Your car is clean', 'سيارتك نظيفة'), 'unlock');
}
// live values for the job UIs (tyre gauge, wash phase)
export function jobView(j) {
  if (!j) return null;
  const u = Math.min(1, j.t / j.dur), eng = engineOf(car());
  if (j.kind === 'air') return { tyres: j.from.tyres.map((p) => p + (eng.psi - p) * u), u };
  if (j.kind === 'wash') { const ph = j.key === 'wash_full' ? ['soak', 'foam', 'brush', 'wax', 'dry'] : ['water', 'brush', 'dry']; return { phase: ph[Math.min(ph.length - 1, Math.floor(u * ph.length))], u }; }
  return { u };
}
export const walkerNear = (v, x, z, r = 3) => { const [wx, wz] = toWorld(v, x, z); return walker.active && Math.hypot(walker.x - wx, walker.z - wz) < r; };
