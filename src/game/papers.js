// Driver & vehicle papers: Tunisian national ID card, motor insurance certificate and vehicle technical
// inspection certificate. Generated once per save, cross-referenced (owner, ID number, plate, chassis)
// and verified field by field at police checkpoints.
import { useGame } from '../store/useGame.js';
import { vehicle } from './vehicleState.js';
import { L, withLang } from '../i18n/core.js';
import { GOVERNORATES } from '../data/governorates.js';
import { MODELS } from '../three/fleet.js';

// ---- calendar (kept here so documents and checkpoints share one clock): 1 km driven = 3 game days
export const BASE_DATE = new Date('2026-11-23T00:00:00Z');
export const gameDay = () => Math.floor((useGame.getState().km || 0) * 3);

// ---- Tunisian first names for other people on the documents (inspectors)
const MALE = [['Mohamed', 'محمد'], ['Ahmed', 'أحمد'], ['Youssef', 'يوسف'], ['Amine', 'أمين'], ['Skander', 'إسكندر'], ['Walid', 'وليد'], ['Hamza', 'حمزة'], ['Aziz', 'عزيز'], ['Habib', 'الحبيب'], ['Mounir', 'منير'], ['Slim', 'سليم'], ['Hedi', 'الهادي']];
const INSURERS = [['STAR Assurances', 'الشركة التونسية للتأمين وإعادة التأمين', '#1f4f9a'], ['COMAR Assurances', 'كومار للتأمين', '#0b6e4f'], ['GAT Assurances', 'جات للتأمين', '#c8102e'],
  ['Maghrebia Assurances', 'المغاربية للتأمين', '#0a5aa8'], ['Lloyd Tunisien', 'اللويد التونسي', '#7a1d2a'], ['Astree Assurances', 'أستري للتأمين', '#1d6b8a'], ['Zitouna Takaful', 'الزيتونة تكافل', '#2c7a55']];
const CENTRES = [['ATTT Tunis Charguia', 'الوكالة الفنية للنقل البري · الشرقية تونس'], ['ATTT Ben Arous', 'الوكالة الفنية للنقل البري · بن عروس'], ['ATTT Sousse', 'الوكالة الفنية للنقل البري · سوسة'],
  ['ATTT Sfax', 'الوكالة الفنية للنقل البري · صفاقس'], ['ATTT Nabeul', 'الوكالة الفنية للنقل البري · نابل'], ['ATTT Gabes', 'الوكالة الفنية للنقل البري · قابس']];
export const COVERAGES = ['liability', 'comprehensive', 'theft', 'fire', 'glass', 'assistance'];
export const COVERAGE_TEXT = {
  liability: ['Third-party liability', 'المسؤولية المدنية'], comprehensive: ['Comprehensive (all risks)', 'كلّ المخاطر'], theft: ['Theft', 'السرقة'],
  fire: ['Fire', 'الحريق'], glass: ['Glass breakage', 'كسر البلّور'], assistance: ['Roadside assistance & towing', 'المساعدة على الطريق والجرّ'],
};

function rng(seed) { let s = seed >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const digits = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const MAKE = (model) => (model === 'gt' ? ['CARTHAGO', 'GT 4.0 V8'] : model.startsWith('wallys') ? ['WALLYSCAR', MODELS[model].name[0].replace('Wallys ', '')] : {
  sedan: ['RENAULT', 'Symbol'], hatch: ['KIA', 'Picanto'], suv: ['HYUNDAI', 'Tucson'], offroad: ['TOYOTA', 'Land Cruiser Prado'], pickup: ['ISUZU', 'D-Max'],
}[model] || ['RENAULT', 'Clio']);
const VIN_PREFIX = { CARTHAGO: 'TNC', WALLYSCAR: 'TWY', RENAULT: 'VF1', KIA: 'KNA', HYUNDAI: 'KMH', TOYOTA: 'JTE', ISUZU: 'MPA' };
export const vehicleInfo = (model, r) => {
  const [make, name] = MAKE(model);
  return { make, name, chassis: (VIN_PREFIX[make] || 'VF1') + Array.from({ length: 14 }, (_, i) => (i < 6 ? LETTERS[Math.floor(r() * LETTERS.length)] : Math.floor(r() * 10))).join('') };
};
// tamper-evident seal: a hash of the fields that must match (the "authenticity" check of the simulation)
export const seal = (...parts) => {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
};

// ---- the player's identity (fixed): every document, the Garage and the checkpoint read it from here.
// Fields that were not provided (father's name, mother's name, address) stay blank rather than invented.
export const PLAYER = {
  surname: ['SAIED', 'سعيد'], first: ['DHIA EDDINE', 'ضياء الدين'], father: null, grandfather: null,
  motherSurname: null, motherFirst: null, gender: 'M', birth: '2001-01-25', birthPlace: ['NABEUL', 'نابل'], gov: 'nabeul', address: null,
};
const isPlayer = (person) => person && person.surname?.[0] === PLAYER.surname[0] && person.first?.[0] === PLAYER.first[0] && person.birth === PLAYER.birth
  && person.birthPlace?.[0] === PLAYER.birthPlace[0] && person.father === null && person.address === null;

// ---- create / refresh papers
export function generatePapers(seed = Date.now() % 1e9) {
  const r = rng(seed);
  const cinNo = '0' + digits(r, 7);
  const plate = { series: 200 + Math.floor(r() * 64), num: 1 + Math.floor(r() * 9998) };
  const person = { cin: cinNo, ...PLAYER, face: Math.floor(r() * 1e6), sig: Math.floor(r() * 1e6), issuedDay: -900 + Math.floor(r() * 600) };
  return { seed, person, plate, insurer: Math.floor(r() * INSURERS.length), centre: Math.floor(r() * CENTRES.length),
    policy: `${digits(r, 3)}/${digits(r, 2)}/${digits(r, 6)}`, vtNo: digits(r, 3) + ' ' + digits(r, 2) + ' ' + digits(r, 6), vtSeq: 1 + Math.floor(r() * 9),
    carried: { cin: true, insurance: true, vt: true } };
}

// documents bound to the vehicle the player drives *now*; re-issued on renewal
export function issueVehiclePapers(p, model, day) {
  const r = rng(p.seed + model.length * 977 + day);
  const v = vehicleInfo(model, rng(p.seed + model.length * 31));
  const reg = `${p.plate.num} تونس ${p.plate.series}`;
  const owner = `${p.person.surname[0]} ${p.person.first[0]}`;
  const ins = { company: p.insurer, policy: p.policy, owner, ownerCin: p.person.cin, reg, make: v.make, model: v.name, chassis: v.chassis, vehicleModel: model,
    issueDay: day, startDay: day, coverage: COVERAGES };
  ins.seal = seal(ins.policy, ins.ownerCin, ins.reg, ins.chassis, ins.startDay);
  const damage = vehicle.damage || 0;
  const vt = { no: p.vtNo, reg, make: v.make, model: v.name, chassis: v.chassis, vehicleModel: model, day, seq: (p.vtSeq || 1) + Math.floor(r() * 3),
    category: model === 'pickup' || model === 'wallys_annibal' ? 'utility' : 'private', centre: p.centre,
    result: damage > 0.55 ? 'rejected' : damage > 0.3 ? 'repairs' : 'approved', inspector: pick(r, MALE) };
  vt.seal = seal(vt.no, vt.reg, vt.chassis, vt.day, vt.result);
  return { ins, vt };
}

export function ensurePapers() {
  let s = useGame.getState();
  if (s.car?.reissue && s.papers?.person) {
    // the save was moved to the black Wallyscar: insurance and inspection follow the new chassis
    const p = { ...s.papers }, model = s.car.model, docs = s.documents || {};
    const iss = issueVehiclePapers(p, model, Math.max(0, (docs.insurance ?? 180) - 365));
    p.ins = iss.ins; p.vt = { ...iss.vt, day: Math.max(0, (docs.vt ?? 365) - 365) }; p.vt.seal = seal(p.vt.no, p.vt.reg, p.vt.chassis, p.vt.day, p.vt.result);
    useGame.setState({ papers: p, car: { ...s.car, reissue: false } });
    s = useGame.getState();
  }
  if (s.papers?.person) {
    if (isPlayer(s.papers.person)) return s.papers;
    // an older save carried a generated identity: rewrite it everywhere (ID card, insurance holder, seals)
    const p = { ...s.papers, person: { cin: s.papers.person.cin, ...PLAYER, face: s.papers.person.face, sig: s.papers.person.sig, issuedDay: s.papers.person.issuedDay } };
    p.cinSeal = seal(p.person.cin, p.person.surname[0], p.person.first[0], p.person.birth);
    if (p.ins) p.ins = { ...p.ins, owner: `${PLAYER.surname[0]} ${PLAYER.first[0]}` };
    useGame.setState({ papers: p });
    return p;
  }
  const p = generatePapers();
  const model = s.car?.model || 'gt';
  const docs = s.documents || { cin: 3650, insurance: 180, vt: 365 };
  const iss = issueVehiclePapers(p, model, Math.max(0, docs.insurance - 365));
  p.ins = iss.ins; p.vt = { ...iss.vt, day: Math.max(0, docs.vt - 365) }; p.vt.seal = seal(p.vt.no, p.vt.reg, p.vt.chassis, p.vt.day, p.vt.result);
  p.cinSeal = seal(p.person.cin, p.person.surname[0], p.person.first[0], p.person.birth);
  useGame.setState({ papers: p });
  return p;
}

// ---- verification at the checkpoint
export const DOC_KEYS = ['cin', 'insurance', 'vt'];
export const FINES = { missing: { cin: 20, insurance: 300, vt: 100 }, expired: { cin: 30, insurance: 250, vt: 120 }, mismatch: { cin: 150, insurance: 400, vt: 200 }, failed: { vt: 120 } };
export const COSTS = { cin: 25, insurance: 380, vt: 35, duplicate: { cin: 25, insurance: 20, vt: 15 } };
export function checkPapers() {
  const s = useGame.getState(), p = ensurePapers(), today = gameDay(), docs = s.documents;
  const model = s.car?.model || 'gt';
  const out = {};
  const v = vehicleInfo(model, rng(p.seed + model.length * 31));
  const reg = `${p.plate.num} تونس ${p.plate.series}`;
  // national ID card
  {
    const reasons = []; let status = 'valid';
    if (!p.carried.cin) { status = 'missing'; reasons.push(L('Not presented', 'لم تُقدَّم')); }
    else if (p.cinSeal !== seal(p.person.cin, p.person.surname[0], p.person.first[0], p.person.birth)) { status = 'mismatch'; reasons.push(L('Security seal does not match', 'الختم الأمني غير مطابق')); }
    else if (docs.cin < today) { status = 'expired'; reasons.push(L('Validity date passed', 'انتهت مدّة الصلاحية')); }
    out.cin = { status, reasons, expires: docs.cin };
  }
  // insurance certificate
  {
    const reasons = []; let status = 'valid'; const ins = p.ins;
    if (!p.carried.insurance) { status = 'missing'; reasons.push(L('Not presented', 'لم تُقدَّم')); }
    else {
      if (ins.seal !== seal(ins.policy, ins.ownerCin, ins.reg, ins.chassis, ins.startDay)) reasons.push(L('Certificate seal invalid', 'ختم الشهادة غير صالح'));
      if (ins.ownerCin !== p.person.cin) reasons.push(L('Owner ID number differs from the ID card', 'رقم بطاقة المالك لا يطابق بطاقة التعريف'));
      if (ins.reg !== reg) reasons.push(L('Registration differs from the vehicle', 'رقم التسجيل لا يطابق السيارة'));
      if (ins.chassis !== v.chassis) reasons.push(L('Chassis number differs: this certificate covers another vehicle', 'رقم الهيكل مختلف: الشهادة تخصّ سيارة أخرى'));
      if (reasons.length) status = 'mismatch';
      else if (docs.insurance < today) { status = 'expired'; reasons.push(L('Cover ended', 'انتهى الضمان')); }
    }
    out.insurance = { status, reasons, expires: docs.insurance };
  }
  // technical inspection
  {
    const reasons = []; let status = 'valid'; const vt = p.vt;
    if (!p.carried.vt) { status = 'missing'; reasons.push(L('Not presented', 'لم تُقدَّم')); }
    else {
      if (vt.seal !== seal(vt.no, vt.reg, vt.chassis, vt.day, vt.result)) reasons.push(L('ATTT stamp invalid', 'ختم الوكالة غير صالح'));
      if (vt.reg !== reg) reasons.push(L('Registration differs from the vehicle', 'رقم التسجيل لا يطابق السيارة'));
      if (vt.chassis !== v.chassis) reasons.push(L('Chassis number differs: issued for another vehicle', 'رقم الهيكل مختلف: صادرة لسيارة أخرى'));
      if (reasons.length) status = 'mismatch';
      else if (vt.result !== 'approved') { status = 'failed'; reasons.push(vt.result === 'rejected' ? L('Inspection result: rejected', 'نتيجة الفحص: مرفوضة') : L('Inspection result: repairs required', 'نتيجة الفحص: إصلاحات مطلوبة')); }
      else if (docs.vt < today) { status = 'expired'; reasons.push(L('Validity date passed', 'انتهت مدّة الصلاحية')); }
    }
    out.vt = { status, reasons, expires: docs.vt };
  }
  DOC_KEYS.forEach((k) => { const st = out[k].status; out[k].fine = st === 'valid' ? 0 : (FINES[st]?.[k] ?? 0); out[k].daysLeft = out[k].expires - today; });
  return out;
}

// ---- fixing a problem on the spot (or in the Garage)
export function resolveCost(k, status) {
  if (status === 'missing') return COSTS.duplicate[k];
  return COSTS[k];
}
export function resolveDoc(k, charge) {
  const s = useGame.getState(), p = { ...ensurePapers() }, today = gameDay(), st = checkPapers()[k].status;
  const model = s.car?.model || 'gt';
  if (st === 'valid') return { ok: true };
  if (k === 'vt' && (vehicle.damage || 0) > 0.3) return { ok: false, msg: L('The car must be repaired before it can pass the technical inspection', 'يجب إصلاح السيارة قبل أن تجتاز الفحص الفنّي') };
  charge(resolveCost(k, st));
  p.carried = { ...p.carried, [k]: true };
  const docs = { ...s.documents };
  if (k === 'cin') {
    if (st !== 'missing') { docs.cin = today + 3650; p.person = { ...p.person, issuedDay: today }; }
    p.cinSeal = seal(p.person.cin, p.person.surname[0], p.person.first[0], p.person.birth);
  } else if (st !== 'missing' || (k === 'insurance' ? p.ins.vehicleModel !== model : p.vt.vehicleModel !== model)) {
    const iss = issueVehiclePapers(p, model, today);
    if (k === 'insurance') { p.ins = iss.ins; docs.insurance = today + 365; }
    else { p.vt = iss.vt; docs.vt = today + 365; }
  }
  useGame.setState({ papers: p, documents: docs });
  return { ok: true };
}
export const setCarried = (k, on) => { const p = ensurePapers(); useGame.setState({ papers: { ...p, carried: { ...p.carried, [k]: on } } }); };

export const insurerInfo = (i) => INSURERS[i] || INSURERS[0];
export const centreInfo = (i) => CENTRES[i] || CENTRES[0];
export const fullName = (p, lang) => withLang(lang, () => L(`${p.person.first[0]} ${p.person.surname[0]}`, `${p.person.first[1]} ${p.person.surname[1]}`));
