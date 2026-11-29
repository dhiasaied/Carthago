// Installs language-aware getters on the static game data (governorates, places, monuments,
// rewards, categories). Code keeps reading g.name, place.name, m.title... and gets the active language.
import { bi } from './core.js';
import { GOV_AR, REGION_AR } from './gov.ar.js';
import { GOV_AR2 } from './gov.ar2.js';
import { GOV_AR3 } from './gov.ar3.js';
import { MON_AR } from './monuments.ar.js';
import { GOVERNORATES } from '../data/governorates.js';
import { PLACES } from '../data/geo.js';
import { MONUMENTS } from '../data/monuments.js';
import { PAINTS, RIMS, ACHIEVEMENTS } from '../data/rewards.js';

export const AR = { ...GOV_AR, ...GOV_AR2, ...GOV_AR3 };

// Raw text of a governorate in a given language (used by the mission generator at load time).
export function govText(g, lang) {
  const a = AR[g.id];
  if (lang !== 'ar' || !a) return { name: g.en, places: g.places.map((p) => p.name), descs: g.places.map((p) => p.desc), specialties: g.specialties, hidden: g.hidden, culture: g.culture };
  return {
    name: g.ar,
    places: a.places.map((p) => p[0]),
    descs: a.places.map((p) => p[1]),
    specialties: a.specialties,
    hidden: a.hidden,
    culture: g.culture.map((c, i) => ({ ...c, title: a.culture[i][0], fact: a.culture[i][1], q: a.culture[i][2], options: a.culture[i][3] })),
  };
}

let installed = false;
export function installDataI18n() {
  if (installed) return;
  installed = true;
  GOVERNORATES.forEach((g, gi) => {
    const a = AR[g.id];
    if (!a) return;
    bi(g, 'name', g.en, g.ar);
    bi(g, 'capital', g.capital, a.capital);
    g.regionKey = g.region;
    bi(g, 'region', g.region, REGION_AR[g.region]);
    bi(g, 'blurb', g.blurb, a.blurb);
    bi(g, 'specialties', [...g.specialties], a.specialties);
    bi(g, 'hidden', [...g.hidden], a.hidden);
    g.places.forEach((p, i) => { bi(p, 'name', p.name, a.places[i]?.[0]); bi(p, 'desc', p.desc, a.places[i]?.[1]); });
    PLACES[gi].forEach((p, i) => { bi(p, 'name', p.name, a.places[i]?.[0]); bi(p, 'desc', p.desc, a.places[i]?.[1]); });
    g.culture.forEach((c, i) => {
      const t = a.culture[i];
      if (!t) return;
      bi(c, 'title', c.title, t[0]); bi(c, 'fact', c.fact, t[1]); bi(c, 'q', c.q, t[2]); bi(c, 'options', [...c.options], t[3]);
    });
  });
  Object.entries(MONUMENTS).forEach(([gov, m]) => {
    const a = MON_AR[gov];
    delete m.fr;
    bi(m, 'name', m.specialty, m.ar);
    if (!a) return;
    ['title', 'history', 'importance', 'heritage', 'souvenir'].forEach((f, i) => bi(m, f, m[f], a[i]));
  });
  const PAINT_AR = {
    'carthage-red': 'أحمر قرطاج', 'jasmine-white': 'أبيض الياسمين', obsidian: 'ليل المدينة', 'sidi-blue': 'أزرق سيدي بوسعيد', 'sahara-sand': 'رمال الصحراء',
    'olive-sfax': 'زيتون صفاقس', 'tozeur-ochre': 'مغرة توزر', 'kairouan-green': 'أخضر القيروان', 'hammamet-teal': 'بحيرة الحمامات', 'eljem-stone': 'حجر الجم',
    'punic-purple': 'الأرجوان الصوري', 'carthago-gold': 'ذهب قرطاج', chrome: 'كروم السراب',
  };
  PAINTS.forEach((p) => bi(p, 'name', p.name, PAINT_AR[p.id]));
  const RIM_AR = { black: 'أسود لامع', silver: 'فضّي مطروق', gold: 'ذهب بوني', red: 'أحمر الهلال' };
  RIMS.forEach((r) => bi(r, 'name', r.name, RIM_AR[r.id]));
  ACHIEVEMENTS.forEach((a) => { const t = ACH_AR[a.id]; if (t) { bi(a, 'name', a.name, t[0]); bi(a, 'desc', a.desc, t[1]); } });
}

export const ACH_AR = {
  first: ['مرحبا!', 'أكمل مهمّتك الأولى'], ten: ['عاشق الطريق', 'أكمل 10 مهام'], fifty: ['مستكشف تونس', 'أكمل 50 مهمّة'],
  hundred: ['قائد المئة في قرطاج', 'أكمل 100 مهمّة'], twofifty: ['زحف حنبعل', 'أكمل 250 مهمّة'], all: ['ابن قرطاج', 'أكمل المهام الـ 480 كلّها'],
  gov: ['بطل محلّي', 'أكمل المهام العشرين لولاية واحدة'], gov6: ['أسطورة جهوية', 'أكمل كلّ مهام 6 ولايات'], visit12: ['نصف الخريطة', 'اكتشف 12 ولاية'],
  visit24: ['من بنزرت إلى برج الخضراء', 'اكتشف الولايات الـ 24 كلّها'], speed200: ['الشهيلي', 'بلغ 200 كم/س'], speed280: ['برق الصحراء', 'بلغ 280 كم/س'],
  stars30: ['جامع النجوم', 'اجمع 30 نجمة'], three: ['بلا أخطاء', 'احصل على 3 نجوم في 10 مهام'], quiz: ['عالم الزيتونة', 'أجب عن 10 أسئلة ثقافية إجابة صحيحة'],
  hidden: ['صائد الكنوز', 'أكمل 10 مهام للأشياء المخفيّة'], courier: ['هريسة إكسبريس', 'أكمل 10 توصيلات'], racer: ['رالي تونس', 'أكمل 10 سباقات أو تحدّيات وقت'],
  km: ['مئة كيلومتر', 'اقطع 100 كم في المجموع'], rich: ['الدينار الذهبي', 'اكسب 25000 دينار'], mon1: ['مستكشف البوّابات', 'أكمل أوّل مهمّة لنُصب المدخل'],
  mon12: ['درب التراث', 'أكمل 12 مهمّة لنُصب المداخل'], mon24: ['البوّابات الأربع والعشرون', 'أكمل مهمّة النُّصب في كلّ ولاية'],
  souv24: ['جامع التذكارات', 'اجمع التذكارات الجهوية الـ 24 كلّها'], photo10: ['المصوّر', 'التقط 10 صور للنُّصب'],
};
