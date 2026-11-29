// Mission generator: exactly 20 hand-themed missions for each of the 24 governorates (480 total).
// Every mission is built from that governorate's real places, specialities and culture.
import { GOVERNORATES } from './governorates.js';
import { PLACES, isLand, govIndexAt } from './geo.js';
import { govText } from '../i18n/data.js';
import { bi, withLang, L } from '../i18n/core.js';

export const CATEGORIES = {
  discovery: { label: 'Landmark Discovery', icon: 'discovery', color: '#f2c14e' },
  exploration: { label: 'Exploration', icon: 'exploration', color: '#4cc9f0' },
  race: { label: 'Checkpoint Race', icon: 'race', color: '#e70013' },
  trial: { label: 'Time Trial', icon: 'trial', color: '#ff7b00' },
  delivery: { label: 'Delivery', icon: 'delivery', color: '#80ed99' },
  hidden: { label: 'Hidden Objects', icon: 'hidden', color: '#c77dff' },
  challenge: { label: 'Driving Challenge', icon: 'challenge', color: '#ff5d8f' },
  cultural: { label: 'Cultural', icon: 'cultural', color: '#f5f0e6' },
};
const CAT_AR = { discovery: 'اكتشاف المعالم', exploration: 'استكشاف', race: 'سباق البوّابات', trial: 'تحدّي الوقت', delivery: 'توصيل', hidden: 'أشياء مخفيّة', challenge: 'تحدّي القيادة', cultural: 'ثقافة' };
Object.entries(CATEGORIES).forEach(([k, c]) => bi(c, 'label', c.label, CAT_AR[k]));
export const DIFFICULTY = ['Easy', 'Medium', 'Hard', 'Expert'];
['سهل', 'متوسّط', 'صعب', 'خبير'].forEach((ar, i) => bi(DIFFICULTY, i, DIFFICULTY[i], ar));
const PACE = [26, 32, 38, 45]; // average units/s expected per difficulty

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// Prefer a point inside the governorate; small governorates (Tunis, Ariana…) may borrow neighbouring land.
function pointNear(p, gi, dist, r, angle) {
  const base = angle ?? r() * Math.PI * 2;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 24; k++) {
      const a = base + k * 0.9;
      const d = dist * (1 - k * 0.02);
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (isLand(x, z) && (pass === 1 || govIndexAt(x, z) === gi)) return { x, z };
    }
  }
  return { x: p.x + 10, z: p.z + 10 };
}
// Points along a->b with sideways wiggle, kept inside the governorate.
function along(a, b, n, gi, r, wiggle = 40) {
  const out = [];
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    const off = (r() - 0.5) * 2 * wiggle;
    let x = a.x + dx * t - (dz / L) * off, z = a.z + dz * t + (dx / L) * off;
    if (!isLand(x, z)) { x = a.x + dx * t; z = a.z + dz * t; }
    out.push({ x, z });
  }
  return out;
}
function loop(c, radius, n, gi, r) {
  const out = [];
  const a0 = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2;
    out.push(pointNear(c, gi, radius * (0.85 + r() * 0.3), r, a));
  }
  return out;
}
const pathLen = (start, cps) => {
  let L = 0, prev = start;
  cps.forEach((c) => { L += Math.hypot(c.x - prev.x, c.z - prev.z); prev = c; });
  return L;
};
const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

function build(g, gi, lang) {
  const AR = lang === 'ar';
  const T = (en, ar) => (AR ? ar : en);
  const tx = govText(g, lang);
  const P = PLACES[gi].map((p, i) => ({ x: p.x, z: p.z, name: tx.places[i], desc: tx.descs[i] }));
  const r = rng(hash(g.id));
  const pl = (i) => P[i % P.length];
  const S = tx.specialties, H = tx.hidden, C = tx.culture;
  const GN = tx.name;
  const km = (a, b) => Math.round(Math.hypot(a.x - b.x, a.z - b.z) / 10) / 10;
  const list = [];

  const add = (m) => {
    const n = list.length + 1;
    const cps = m.checkpoints.map((c, i) => ({ r: 14, type: 'checkpoint', label: T(`Checkpoint ${i + 1}`, `نقطة العبور ${i + 1}`), ...c }));
    const L = pathLen(m.start, cps) + (m.extraLen || 0);
    const d = m.difficulty;
    const par = Math.round(L / PACE[d] + 8 + (m.holdTime || 0));
    const timeLimit = m.timed ? Math.max(m.tight ? 22 : 30, Math.round(L / (PACE[d] * (m.tight ? 1.0 : 0.85)) + (m.tight ? 8 : 15))) : null;
    const coins = Math.round((120 + d * 110 + L * 0.12 + (m.bonusCoins || 0)) / 10) * 10;
    list.push({
      id: `${g.id}-${String(n).padStart(2, '0')}`,
      n, gov: g.id, govName: GN,
      title: m.title, description: m.description, category: m.category,
      difficulty: d, objectives: m.objectives,
      start: { x: m.start.x, z: m.start.z, heading: headingTo(m.start, cps[0] || m.start), label: m.startLabel },
      destination: m.destination,
      checkpoints: cps, kind: m.kind, anyOrder: !!m.anyOrder,
      timeLimit, par, minSpeed: m.minSpeed || 0, maxHits: m.maxHits ?? null,
      items: m.items || null, holdTime: m.holdTime || 0, quiz: m.quiz || null, fact: m.fact || null,
      distance: Math.round(L),
      reward: { coins, xp: 40 + d * 35, item: m.item || null },
    });
  };

  // 1-3 · Landmark discovery (drive, then hold still to photograph)
  [0, 1, 2].forEach((k) => {
    const target = pl(k + (k > 0 ? 1 : 0));
    const start = pointNear(target, gi, 260 + k * 60, r);
    add({
      category: 'discovery', kind: 'route', difficulty: k === 2 ? 1 : 0,
      title: T(`Discover ${target.name}`, `اكتشف ${target.name}`),
      description: T(`${target.desc} Drive to ${target.name} and stop at the viewpoint to capture it for your travel journal.`, `${target.desc} قُد إلى ${target.name} وتوقّف عند نقطة المشاهدة لتلتقطها في دفتر رحلتك.`),
      start, startLabel: T(`${km(start, target)} km from ${target.name}`, `على بعد ${km(start, target)} كم من ${target.name}`),
      destination: target.name,
      checkpoints: [{ x: target.x, z: target.z, type: 'photo', label: T(`${target.name} viewpoint`, `نقطة مشاهدة ${target.name}`), r: 22 }],
      holdTime: 2.5,
      objectives: [T(`Reach ${target.name}`, `صِل إلى ${target.name}`), T('Stop inside the golden ring for 2.5 s to take the photo', 'توقّف داخل الحلقة الذهبية 2.5 ث لالتقاط الصورة')],
      item: T(`Postcard: ${target.name}`, `بطاقة بريدية: ${target.name}`),
    });
  });

  // 4 · Grand tour (any order)
  {
    const stops = [pl(0), pl(3), pl(4)];
    const start = pointNear(pl(0), gi, 120, r);
    const names = stops.map((s) => s.name).join(T(', ', '، '));
    add({
      category: 'exploration', kind: 'route', anyOrder: true, difficulty: 1,
      title: T(`${GN} Grand Tour`, `الجولة الكبرى في ${GN}`),
      description: T(`A sweeping tour of ${GN}: visit ${names} in any order you like.`, `جولة شاملة في ${GN}: زُر ${names} بالترتيب الذي تريده.`),
      start, startLabel: T(`Outskirts of ${pl(0).name}`, `ضواحي ${pl(0).name}`), destination: stops.map((s) => s.name).join(' · '),
      checkpoints: stops.map((s) => ({ x: s.x, z: s.z, label: s.name, type: 'visit', r: 20 })),
      objectives: stops.map((s) => T(`Visit ${s.name}`, `زُر ${s.name}`)),
    });
  }
  // 5 · Backroads around a place
  {
    const c = pl(5);
    const pts = loop(c, 160, 4, gi, r);
    add({
      category: 'exploration', kind: 'route', anyOrder: true, difficulty: 0,
      title: T(`Backroads of ${c.name}`, `الطرق الريفية حول ${c.name}`),
      description: T(`Leave the highway behind and explore the countryside around ${c.name}. Find the four scenic lookouts.`, `اترك الطريق الرئيسية واستكشف الريف حول ${c.name}. اعثر على نقاط المشاهدة الأربع.`),
      start: { x: c.x, z: c.z }, startLabel: c.name, destination: T('Four scenic lookouts', 'أربع نقاط مشاهدة'),
      checkpoints: pts.map((p, i) => ({ ...p, label: T(`Lookout ${i + 1}`, `نقطة المشاهدة ${i + 1}`), type: 'visit', r: 18 })),
      objectives: [T('Find all four scenic lookouts', 'اعثر على نقاط المشاهدة الأربع'), T('Any order', 'بأيّ ترتيب')],
    });
  }
  // 6 · Coast-to-town road trip
  {
    const a = pl(1), b = pl(4);
    const mids = along(a, b, 3, gi, r, 50);
    add({
      category: 'exploration', kind: 'route', difficulty: 1,
      title: T(`Road Trip: ${a.name} to ${b.name}`, `رحلة برّية: من ${a.name} إلى ${b.name}`),
      description: T(`Take the scenic route from ${a.name} to ${b.name}, stopping at the local cafes along the way.`, `اسلك الطريق الجميلة من ${a.name} إلى ${b.name}، وتوقّف في المقاهي المحلّية على الطريق.`),
      start: pointNear(a, gi, 40, r), startLabel: a.name, destination: b.name,
      checkpoints: [...mids.map((p, i) => ({ ...p, label: T(`Cafe stop ${i + 1}`, `استراحة المقهى ${i + 1}`) })), { x: b.x, z: b.z, label: b.name, type: 'finish', r: 20 }],
      objectives: [T('Stop at three roadside cafes', 'توقّف في ثلاثة مقاهٍ على الطريق'), T(`Arrive in ${b.name}`, `صِل إلى ${b.name}`)],
    });
  }
  // 7-9 · Checkpoint races
  {
    const a = pl(0), b = pl(2);
    const cps = along(a, b, 5, gi, r, 35);
    add({
      category: 'race', kind: 'route', timed: true, difficulty: 1,
      title: T(`${a.name} – ${b.name} Sprint`, `سباق ${a.name} – ${b.name}`),
      description: T(`A flat-out checkpoint sprint between ${a.name} and ${b.name}. Hit every gate before the clock runs out.`, `سباق بأقصى سرعة عبر البوّابات بين ${a.name} و${b.name}. اعبر كلّ البوّابات قبل نفاد الوقت.`),
      start: pointNear(a, gi, 30, r), startLabel: a.name, destination: b.name,
      checkpoints: [...cps, { x: b.x, z: b.z, label: T('Finish', 'خطّ الوصول'), type: 'finish', r: 18 }],
      objectives: [T('Pass all 5 gates in order', 'اعبر البوّابات الخمس بالترتيب'), T(`Finish at ${b.name} before time runs out`, `أنهِ السباق في ${b.name} قبل نفاد الوقت`)],
    });
  }
  {
    const c = pl(3);
    const cps = loop(c, 190, 8, gi, r);
    add({
      category: 'race', kind: 'route', timed: true, difficulty: 2,
      title: T(`${c.name} Circuit`, `حلبة ${c.name}`),
      description: T(`Eight gates form a lap around ${c.name}. Keep it tidy through the corners and beat the clock.`, `ثماني بوّابات تشكّل دورة حول ${c.name}. حافظ على مسارك في المنعطفات واهزم الساعة.`),
      start: { x: c.x, z: c.z }, startLabel: c.name, destination: T(`${c.name} (lap)`, `${c.name} (دورة)`),
      checkpoints: [...cps, { x: cps[0].x, z: cps[0].z, label: T('Finish line', 'خطّ الوصول'), type: 'finish', r: 16 }],
      objectives: [T('Complete one lap through 8 gates', 'أكمل دورة واحدة عبر 8 بوّابات'), T('Beat the lap time', 'اهزم زمن الدورة')],
      bonusCoins: 60,
    });
  }
  {
    const a = pl(4), b = pl(5), c = pl(1);
    const cps = [...along(a, b, 2, gi, r, 30), { x: b.x, z: b.z, label: b.name }, ...along(b, c, 2, gi, r, 30)];
    add({
      category: 'race', kind: 'route', timed: true, difficulty: 2,
      title: T(`${GN} Rally`, `رالي ${GN}`),
      description: T(`The ${GN} Rally links ${a.name}, ${b.name} and ${c.name}. Mixed surfaces, no mercy.`, `يربط رالي ${GN} بين ${a.name} و${b.name} و${c.name}. طرقات متنوّعة ولا رحمة.`),
      start: pointNear(a, gi, 25, r), startLabel: a.name, destination: c.name,
      checkpoints: [...cps, { x: c.x, z: c.z, label: T('Rally finish', 'نهاية الرالي'), type: 'finish', r: 18 }],
      objectives: [T(`Rally through ${b.name}`, `مُرّ عبر ${b.name}`), T(`Finish at ${c.name}`, `أنهِ في ${c.name}`), T('Stay ahead of the clock', 'تقدّم على الساعة')],
      bonusCoins: 80,
    });
  }
  // 10-11 · Time trials (tight limits)
  {
    const a = pl(1), b = pl(3);
    add({
      category: 'trial', kind: 'route', timed: true, tight: true, difficulty: 2,
      title: T(`Against the Clock: ${a.name} to ${b.name}`, `ضدّ الساعة: من ${a.name} إلى ${b.name}`),
      description: T(`A pure time trial from ${a.name} to ${b.name}. Choose your line, use your boost and don't look back.`, `تحدٍّ خالص ضدّ الوقت من ${a.name} إلى ${b.name}. اختر مسارك واستعمل التوربو ولا تلتفت إلى الوراء.`),
      start: pointNear(a, gi, 150, r), startLabel: T(`Outside ${a.name}`, `خارج ${a.name}`), destination: b.name,
      checkpoints: [...along(a, b, 2, gi, r, 15), { x: b.x, z: b.z, label: T('Finish', 'خطّ الوصول'), type: 'finish', r: 18 }],
      objectives: [T(`Reach ${b.name} within the tight time limit`, `صِل إلى ${b.name} ضمن المهلة الضيّقة`)],
    });
  }
  {
    const a = pl(5), b = pl(0);
    add({
      category: 'trial', kind: 'route', timed: true, tight: true, difficulty: 3,
      title: T(`${a.name} Dash`, `اندفاعة ${a.name}`),
      description: T(`The legendary dash from ${a.name} to ${b.name}. Only expert drivers make it inside the limit.`, `الاندفاعة الأسطورية من ${a.name} إلى ${b.name}. لا ينجح ضمن المهلة إلا السائقون الخبراء.`),
      start: pointNear(a, gi, 150, r), startLabel: T(`Outside ${a.name}`, `خارج ${a.name}`), destination: b.name,
      checkpoints: [...along(a, b, 3, gi, r, 20), { x: b.x, z: b.z, label: T('Finish', 'خطّ الوصول'), type: 'finish', r: 18 }],
      objectives: [T('Pass 3 split gates', 'اعبر 3 بوّابات توقيت'), T(`Reach ${b.name} inside the expert limit`, `صِل إلى ${b.name} ضمن مهلة الخبراء`)],
      bonusCoins: 120,
    });
  }
  // 12-14 · Deliveries
  [
    [S[0], 2, 0, T('Delivery', 'توصيل'), 1],
    [S[1], 4, 1, T('Express', 'توصيل سريع:'), 1],
    [S[2], 3, 5, T('Courier', 'ساعي'), 2],
  ].forEach(([goods, from, to, word, d]) => {
    const a = pl(from), b = pl(to === from ? to + 1 : to);
    const gl = AR ? goods : goods.toLowerCase();
    add({
      category: 'delivery', kind: 'delivery', timed: true, difficulty: d,
      title: T(`${goods} ${word}`, `${word} ${goods}`),
      description: T(`Collect a load of ${gl} in ${a.name} and deliver it fresh to ${b.name}.`, `اجمع حمولة من ${gl} في ${a.name} وأوصلها طازجة إلى ${b.name}.`),
      start: pointNear(a, gi, 90, r), startLabel: T(`Near ${a.name}`, `قرب ${a.name}`), destination: b.name,
      checkpoints: [
        { x: a.x, z: a.z, label: T(`Pick up ${goods}`, `استلم ${goods}`), type: 'pickup', r: 18 },
        { x: b.x, z: b.z, label: T(`Deliver to ${b.name}`, `سلّم في ${b.name}`), type: 'dropoff', r: 18 },
      ],
      objectives: [T(`Pick up ${gl} in ${a.name}`, `استلم ${gl} في ${a.name}`), T(`Deliver to ${b.name} before time runs out`, `سلّم في ${b.name} قبل نفاد الوقت`)],
      item: d === 2 ? T(`Crate of ${goods}`, `صندوق ${goods}`) : null,
    });
  });
  // 15-16 · Hidden objects
  [[H[0], 0, 1], [H[1], 4, 2]].forEach(([thing, pi, d]) => {
    const c = pl(pi);
    const count = 5;
    const items = loop(c, 70 + d * 25, count, gi, r).map((p) => ({ x: p.x + (r() - 0.5) * 30, z: p.z + (r() - 0.5) * 30 }))
      .map((p) => (isLand(p.x, p.z) ? p : { x: c.x + (r() - 0.5) * 40, z: c.z + (r() - 0.5) * 40 }));
    const tl = AR ? thing : thing.toLowerCase();
    add({
      category: 'hidden', kind: 'hidden', difficulty: d,
      title: T(`Hidden ${thing} of ${c.name}`, `${thing} المخفيّة في ${c.name}`),
      description: T(`Legend says ${tl} lie scattered around ${c.name}. They only reveal themselves when you are close: follow the signal.`, `تقول الأسطورة إنّ ${tl} متناثرة حول ${c.name}. لا تظهر إلا حين تقترب منها: اتبع الإشارة.`),
      start: { x: c.x, z: c.z }, startLabel: c.name, destination: T(`Around ${c.name}`, `حول ${c.name}`),
      checkpoints: [], items,
      extraLen: (70 + d * 25) * 6,
      objectives: [T(`Find all ${count} ${tl}`, `اعثر على ${count} من ${tl}`), T('Use the signal meter: it pulses faster when you are close', 'استعمل مقياس الإشارة: ينبض أسرع كلّما اقتربت')],
      item: `${thing} (${GN})`,
    });
  });
  // 17 · Speed traps
  {
    const a = pl(2), b = pl(4);
    const traps = along(a, b, 3, gi, r, 10);
    const minSpeed = 150 + Math.round(r() * 3) * 10;
    add({
      category: 'challenge', kind: 'speed', difficulty: 2, minSpeed,
      title: T(`Speed Trap at ${a.name}`, `فخّ السرعة في ${a.name}`),
      description: T(`Three speed cameras sit on the road out of ${a.name}. Fly through each one above ${minSpeed} km/h.`, `ثلاثة رادارات على الطريق الخارجة من ${a.name}. اعبر كلّاً منها بسرعة تفوق ${minSpeed} كم/س.`),
      start: pointNear(a, gi, 200, r), startLabel: T(`Run-up to ${a.name}`, `الانطلاق نحو ${a.name}`), destination: b.name,
      checkpoints: traps.map((p, i) => ({ ...p, label: T(`Speed trap ${i + 1}`, `فخّ السرعة ${i + 1}`), type: 'speed', r: 16 })),
      objectives: [T(`Pass 3 speed traps above ${minSpeed} km/h`, `اعبر 3 رادارات بسرعة تفوق ${minSpeed} كم/س`), T('Slow traps must be retried', 'أعد المحاولة في الرادارات البطيئة')],
    });
  }
  // 18 · Clean drive slalom
  {
    const a = pl(1), b = pl(5);
    add({
      category: 'challenge', kind: 'route', difficulty: 3, maxHits: 2,
      title: T(`Clean Drive to ${b.name}`, `قيادة نظيفة إلى ${b.name}`),
      description: T(`A precision slalom from ${a.name} to ${b.name}. Thread the narrow gates and hit nothing: two touches and you're out.`, `سلالوم دقيق من ${a.name} إلى ${b.name}. مُرّ عبر البوّابات الضيّقة ولا تصطدم بشيء: لمستان وتخرج.`),
      start: pointNear(a, gi, 150, r), startLabel: T(`Outside ${a.name}`, `خارج ${a.name}`), destination: b.name,
      checkpoints: [...along(a, b, 6, gi, r, 45).map((p, i) => ({ ...p, label: T(`Slalom gate ${i + 1}`, `بوّابة السلالوم ${i + 1}`), r: 10 })), { x: b.x, z: b.z, label: b.name, type: 'finish', r: 16 }],
      objectives: [T('Pass 6 narrow slalom gates', 'اعبر 6 بوّابات سلالوم ضيّقة'), T('No more than 2 collisions', 'لا أكثر من اصطدامين')],
      bonusCoins: 90,
    });
  }
  // 19-20 · Cultural missions with a quiz on arrival
  C.forEach((c, k) => {
    const place = pl(c.place);
    add({
      category: 'cultural', kind: 'quiz', difficulty: k,
      title: c.title,
      description: T(`${c.fact} Drive to ${place.name} to learn more and answer the guide's question.`, `${c.fact} قُد إلى ${place.name} لتعرف المزيد وتجيب عن سؤال المرشد.`),
      start: pointNear(place, gi, 220, r), startLabel: T(`Road to ${place.name}`, `الطريق إلى ${place.name}`), destination: place.name,
      checkpoints: [{ x: place.x, z: place.z, label: place.name, type: 'quiz', r: 22 }],
      objectives: [T(`Travel to ${place.name}`, `سافر إلى ${place.name}`), T('Answer the guide\'s question (bonus for a correct answer)', 'أجب عن سؤال المرشد (مكافأة للإجابة الصحيحة)')],
      quiz: { q: c.q, options: c.options, a: c.a }, fact: c.fact,
      item: T(`Heritage badge: ${c.title}`, `وسام التراث: ${c.title}`),
    });
  });

  return list;
}

// Both languages are generated with identical geometry; the English objects expose the active
// language through getters, so every screen re-reads its text after a language switch.
function bilingual(en, ar) {
  en.forEach((m, i) => {
    const a = ar[i];
    ['title', 'description', 'objectives', 'destination', 'fact', 'govName'].forEach((f) => bi(m, f, m[f], a[f]));
    bi(m.start, 'label', m.start.label, a.start.label);
    bi(m.reward, 'item', m.reward.item, a.reward.item);
    m.checkpoints.forEach((c, k) => bi(c, 'label', c.label, a.checkpoints[k].label));
    if (m.quiz) { bi(m.quiz, 'q', m.quiz.q, a.quiz.q); bi(m.quiz, 'options', m.quiz.options, a.quiz.options); }
  });
  return en;
}

export const MISSIONS_BY_GOV = Object.fromEntries(GOVERNORATES.map((g, gi) => [g.id, bilingual(build(g, gi, 'en'), build(g, gi, 'ar'))]));
export const ALL_MISSIONS = Object.values(MISSIONS_BY_GOV).flat();

// Guarantee unique titles across all 480 missions, in each language.
{
  const seen = { en: new Set(), ar: new Set() };
  ALL_MISSIONS.forEach((m) => {
    const t = { en: withLang('en', () => m.title), ar: withLang('ar', () => m.title) };
    ['en', 'ar'].forEach((lang) => {
      if (seen[lang].has(t[lang])) t[lang] = `${t[lang]} (${withLang(lang, () => m.govName)})`;
      seen[lang].add(t[lang]);
    });
    bi(m, 'title', t.en, t.ar);
  });
}
export const MISSION_BY_ID = Object.fromEntries(ALL_MISSIONS.map((m) => [m.id, m]));
export const TOTAL_MISSIONS = ALL_MISSIONS.length;
