// The car's consumables: fuel, tyre pressures, cleanliness and engine oil. Serviced at petrol stations.
//
// Scale: the map is compressed (about 1:110 against real Tunisia), so consumption is scaled up by
// FUEL_SCALE to make a tank last a sensible playing time (a 45 L tank lasts roughly 15-20 minutes).
import { vehicle } from './vehicleState.js';
import { useGame } from '../store/useGame.js';
import { L } from '../i18n/core.js';
import { govIndexAt } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { ensurePapers } from './papers.js';

export const FUEL_SCALE = 40;
// fuel family per model: petrol engines take Unleaded / Super Petrol, diesels take Diesel / Diesel 50
export const ENGINE = {
  gt: { fuel: 'petrol', tank: 60, l100: 12, psi: 2.4 }, wallys_iris: { fuel: 'petrol', tank: 45, l100: 7.2, psi: 2.2 }, wallys_216: { fuel: 'petrol', tank: 45, l100: 6.8, psi: 2.2 },
  wallys_izis: { fuel: 'petrol', tank: 40, l100: 7.5, psi: 2.0 }, wallys_wolf: { fuel: 'petrol', tank: 40, l100: 8.5, psi: 1.8 }, wallys_annibal: { fuel: 'diesel', tank: 60, l100: 8.8, psi: 2.6 },
  sedan: { fuel: 'petrol', tank: 50, l100: 6.5, psi: 2.2 }, suv: { fuel: 'diesel', tank: 62, l100: 7.8, psi: 2.4 }, offroad: { fuel: 'diesel', tank: 80, l100: 10.5, psi: 2.4 }, pickup: { fuel: 'diesel', tank: 76, l100: 9.2, psi: 2.8 },
};
export const engineOf = (model) => ENGINE[model] || ENGINE.wallys_iris;

// Tunisian pump grades and indicative prices per litre (TND). Approximate; set by the state in Tunisia.
export const FUELS = {
  sansplomb: { en: 'Unleaded', ar: 'بنزين خالٍ من الرصاص', price: 2.525, fam: 'petrol', color: '#1f8a3a' },
  essence: { en: 'Super Petrol', ar: 'بنزين ممتاز', price: 2.790, fam: 'petrol', color: '#c8001a' },
  diesel: { en: 'Diesel', ar: 'ديزل', price: 2.205, fam: 'diesel', color: '#f2c200' },
  gasoil50: { en: 'Diesel 50 (low sulphur)', ar: 'قازوال 50 (قليل الكبريت)', price: 2.405, fam: 'diesel', color: '#1f5fae' },
};
export const FUEL_KEYS = Object.keys(FUELS);

export const care = { fuel: 30, tyres: [2.2, 2.2, 2.2, 2.2], dirt: 0.15, oil: 0.8, warned: {} };
export function loadCare() {
  const s = useGame.getState(), c = s.carCare;
  const eng = engineOf(s.car?.model);
  if (c && typeof c.fuel === 'number') Object.assign(care, { fuel: Math.min(eng.tank, c.fuel), tyres: c.tyres?.length === 4 ? c.tyres : [eng.psi, eng.psi, eng.psi, eng.psi], dirt: c.dirt ?? 0.15, oil: c.oil ?? 0.8 });
  else Object.assign(care, { fuel: eng.tank * 0.6, tyres: [eng.psi - 0.15, eng.psi - 0.05, eng.psi - 0.2, eng.psi - 0.1], dirt: 0.25, oil: 0.7 });
  vehicle.fuel = care.fuel;
}
export const saveCare = () => useGame.setState({ carCare: { fuel: +care.fuel.toFixed(2), tyres: care.tyres.map((p) => +p.toFixed(2)), dirt: +care.dirt.toFixed(3), oil: +care.oil.toFixed(3) } });

let lastOdo = null, tSave = 0, loaded = false;
export function tickCare(dt) {
  if (!loaded) { loadCare(); loaded = true; ensurePapers(); }   // also re-issues papers for a migrated car
  const s = useGame.getState(), eng = engineOf(s.car?.model);
  const odo = vehicle.odometer || 0;
  if (lastOdo === null) lastOdo = odo;
  const dm = Math.max(0, odo - lastOdo); lastOdo = odo;
  if (dm > 0 && dm < 200) {
    const km = dm / 1000, kmh = vehicle.kmh || 0;
    // more fuel at high speed and with the nitro on
    const burn = (eng.l100 / 100) * km * FUEL_SCALE * (1 + Math.pow(kmh / 130, 2) * 0.6) * (vehicle.boosting ? 1.8 : 1);
    care.fuel = Math.max(0, care.fuel - burn);
    for (let i = 0; i < 4; i++) care.tyres[i] = Math.max(1.2, care.tyres[i] - km * FUEL_SCALE * 0.004 * (1 + i * 0.15));
    const gov = GOVERNORATES[govIndexAt(vehicle.x, vehicle.z)];
    const dusty = !vehicle.onRoad || ['desert', 'oasis', 'steppe'].includes(gov?.biome);
    care.dirt = Math.min(1, care.dirt + km * FUEL_SCALE * (dusty ? 0.012 : 0.004));
    care.oil = Math.max(0, care.oil - km * FUEL_SCALE * 0.0025);
    if (care.oil <= 0.05) vehicle.damage = Math.min(0.6, (vehicle.damage || 0) + km * 0.5);   // running on old oil wears the engine
  }
  vehicle.fuel = care.fuel;
  vehicle.tank = eng.tank;
  const low = care.tyres.some((p) => p < eng.psi - 0.45);
  vehicle.tyreGrip = low ? 0.9 : 1;
  vehicle.dirt = care.dirt;
  // warnings, once each until fixed
  const warn = (k, on, title, body) => { if (on && !care.warned[k]) { care.warned[k] = true; s.toast(title, body, 'accident'); } if (!on) care.warned[k] = false; };
  warn('fuel', care.fuel < eng.tank * 0.12 && care.fuel > 0, L('Fuel reserve', 'احتياطي الوقود'), L('Find a petrol station: Map, Stations', 'ابحث عن محطة بنزين: الخريطة، المحطات'));
  warn('empty', care.fuel <= 0, L('Out of fuel', 'نفد الوقود'), L('The engine has stopped. Call for a fuel can from the dashboard.', 'توقّف المحرّك. اطلب جرّة وقود من لوحة القيادة.'));
  warn('tyres', low, L('Low tyre pressure', 'ضغط العجلات منخفض'), L('Less grip: use the air station at a petrol station', 'تماسك أقلّ: استعمل محطة الهواء في محطة البنزين'));
  warn('oil', care.oil < 0.12, L('Oil change due', 'حان موعد تغيير الزيت'), L('An oil change at a petrol station protects the engine', 'الفيدانج في محطة البنزين يحمي المحرّك'));
  tSave += dt;
  if (tSave > 3) { tSave = 0; saveCare(); }
}
// a jerrycan brought by roadside assistance when the tank is empty
export function fuelCan() {
  const s = useGame.getState();
  if (s.coins < 15) { s.toast(L('Not enough dinars', 'لا يكفي رصيدك'), '15 DT', 'accident'); return; }
  useGame.setState({ coins: Math.round((s.coins - 15) * 1000) / 1000 });
  care.fuel = Math.max(care.fuel, 5); saveCare();
  s.toast(L('Fuel can delivered · 5 L', 'وصلت جرّة وقود · 5 ل'), L('15 DT · drive to a petrol station', '15 د.ت · توجّه إلى محطة بنزين'), 'gps');
}
export function setFuel(l) { care.fuel = l; vehicle.fuel = l; saveCare(); }
