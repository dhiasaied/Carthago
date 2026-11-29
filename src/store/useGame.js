import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { MISSION_BY_ID, MISSIONS_BY_GOV, CATEGORIES } from '../data/missions.js';
import { GOVERNORATES } from '../data/governorates.js';
import { ACHIEVEMENTS, PAINTS, RIMS, LEVELS } from '../data/rewards.js';
import { routeBetween } from '../data/roads.js';
import { MONUMENTS } from '../data/monuments.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { vehicle, teleport } from '../game/vehicleState.js';
import { L, DT } from '../i18n/core.js';
import { migrateCollectibles } from '../i18n/collect.js';
import { violationLabel } from '../i18n/traffic.js';

let toastId = 1;

const DEFAULT_SETTINGS = {
  camera: 'chase', quality: 'high', timeOfDay: 'day', labels: true, touch: 'auto', units: 'kmh', minimap: true, sound: true, volume: 0.6, weather: 'clear', accidents: true, trafficRules: true,
};
// the player's own car: a black Wallyscar Iris (v2 marks saves already moved to it)
const DEFAULT_CAR = { paint: 'obsidian', rim: 'black', livery: false, flag: false, model: 'wallys_iris', v2: true };

export function progressSnapshot(s) {
  const entries = Object.entries(s.progress);
  const byCat = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, 0]));
  let stars = 0, three = 0;
  entries.forEach(([id, p]) => {
    const m = MISSION_BY_ID[id];
    if (m) byCat[m.category]++;
    stars += p.stars; if (p.stars === 3) three++;
  });
  const fullGovs = GOVERNORATES.filter((g) => MISSIONS_BY_GOV[g.id].every((m) => s.progress[m.id])).length;
  return {
    done: entries.length, stars, threeStars: three, byCat, fullGovs,
    discovered: s.discovered.length, topSpeed: s.topSpeed, quizRight: s.quizRight,
    km: s.km, coinsEarned: s.coinsEarned,
    monuments: Object.values(s.monuments || {}).filter((m) => m.done).length,
    souvenirs: Object.values(s.monuments || {}).filter((m) => m.souvenir).length,
    photos: s.photoCount || 0,
  };
}

export const useGame = create(
  persist(
    (set, get) => ({
      // ---------- persisted ----------
      progress: {}, // missionId -> { stars, best, score, at }
      coins: 0,
      coinsEarned: 0,
      xp: 0,
      discovered: ['tunis'],
      achievements: [],
      collectibles: [],
      quizRight: 0,
      topSpeed: 0,
      km: 0,
      settings: DEFAULT_SETTINGS,
      car: DEFAULT_CAR,
      speedMode: 'sport',
      monuments: {}, // gov -> { reached, photo, souvenir, done }
      // vehicle papers (expiry as game day: 1 km driven = 8 hours), driving licence and fines
      documents: { cin: 3650, insurance: 180, vt: 365 },
      papers: null, purchases: {}, tickets: [],
      fines: [], phoneMsgs: [], carCare: null, look: { hair: 'quiff', beard: 'clean' },
      licencePoints: 12,
      fineDebt: 0,
      violations: [],
      restrictionUntil: 0,
      photoCount: 0,

      // ---------- session ----------
      hero: true,
      panel: null,
      selectedGov: 'tunis',
      missionFilter: { category: 'all', status: 'all' },
      active: null, // running mission state
      result: null,
      gps: null,
      toasts: [],
      currentGov: 'tunis',

      // ---------- UI ----------
      setHero: (hero) => set({ hero }),
      openPanel: (panel) => set({ panel, hero: false }),
      closePanel: () => set({ panel: null }),
      selectGov: (selectedGov) => set({ selectedGov }),
      setMissionFilter: (f) => set((s) => ({ missionFilter: { ...s.missionFilter, ...f } })),
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      setCar: (k, v) => set((s) => ({ car: { ...s.car, [k]: v } })),
      setSpeedMode: (speedMode) => set({ speedMode }),
      cycleCamera: () => {
        const order = ['chase', 'far', 'hood', 'top', 'cinematic'];
        const c = get().settings.camera;
        get().setSetting('camera', order[(order.indexOf(c) + 1) % order.length]);
      },
      toast: (title, body, kind = 'info') => {
        const id = toastId++;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, body, kind }] }));
        setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
      },

      // ---------- world ----------
      enterGov: (id) => {
        const s = get();
        if (s.currentGov === id) return;
        set({ currentGov: id });
        if (!s.discovered.includes(id)) {
          const g = GOVERNORATES.find((x) => x.id === id);
          set({ discovered: [...s.discovered, id] });
          get().toast(L('Governorate discovered', 'ولاية جديدة مكتشفة'), L(`${g.en} · ${g.ar}`, `${g.ar} · ${g.region}`), 'discover');
          get().checkAchievements();
        }
      },
      noteSpeed: (kmh) => { if (kmh > get().topSpeed + 1) set({ topSpeed: Math.round(kmh) }); },
      addKm: (km) => set((s) => ({ km: s.km + km })),

      setGps: (target) => {
        if (!target) return set({ gps: null });
        const route = routeBetween([vehicle.x, vehicle.z], [target.x, target.z]);
        set({ gps: { ...target, route } });
        get().toast(L('GPS route set', 'تمّ ضبط مسار GPS'), target.name, 'gps');
      },
      refreshGps: () => {
        const g = get().gps;
        if (g) set({ gps: { ...g, route: routeBetween([vehicle.x, vehicle.z], [g.x, g.z]) } });
      },
      fastTravel: (x, z, heading = 0, label) => {
        teleport(x, z, heading);
        set({ panel: null, hero: false });
        if (label) get().toast(L('Fast travel', 'انتقال سريع'), label, 'gps');
      },

      // ---------- missions ----------
      startMission: (id) => {
        const m = MISSION_BY_ID[id];
        if (!m) return;
        teleport(m.start.x, m.start.z, m.start.heading);
        vehicle.hits = 0;
        set({
          panel: null, hero: false, result: null, gps: null, selectedGov: m.gov,
          active: {
            id, status: 'countdown', countdownEnd: performance.now() + 3000, startTime: 0,
            idx: 0, visited: [], collected: [], hitsAtStart: 0, quizChoice: null, trapMsg: null,
          },
        });
      },
      beginRunning: () => set((s) => (s.active ? { active: { ...s.active, status: 'running', startTime: performance.now() } } : {})),
      cancelMission: () => set({ active: null }),
      restartMission: () => { const a = get().active || get().result; if (a) get().startMission(a.id); },
      setActive: (patch) => set((s) => (s.active ? { active: { ...s.active, ...patch } } : {})),

      reachCheckpoint: (i) => {
        const s = get(); const a = s.active; if (!a || a.status !== 'running') return;
        const m = MISSION_BY_ID[a.id];
        const cp = m.checkpoints[i];
        if (m.anyOrder) {
          if (a.visited.includes(i)) return;
          const visited = [...a.visited, i];
          set({ active: { ...a, visited } });
          s.toast(cp.label, `${visited.length} / ${m.checkpoints.length}`, 'cp');
          if (visited.length === m.checkpoints.length) get().completeMission();
          return;
        }
        if (i !== a.idx) return;
        const next = i + 1;
        if (cp.type === 'pickup') s.toast(L('Cargo loaded', 'تمّ تحميل البضاعة'), cp.label, 'cp');
        if (cp.type === 'quiz') { set({ active: { ...a, idx: next, status: 'quiz' } }); return; }
        if (next >= m.checkpoints.length) { set({ active: { ...a, idx: next } }); get().completeMission(); return; }
        set({ active: { ...a, idx: next, trapMsg: null } });
      },
      collectItem: (i) => {
        const a = get().active; if (!a || a.status !== 'running' || a.collected.includes(i)) return;
        const m = MISSION_BY_ID[a.id];
        const collected = [...a.collected, i];
        set({ active: { ...a, collected } });
        get().toast(L('Found!', 'وجدتها!'), `${collected.length} / ${m.items.length}`, 'cp');
        if (collected.length === m.items.length) get().completeMission();
      },
      answerQuiz: (choice) => {
        const a = get().active; if (!a) return;
        const m = MISSION_BY_ID[a.id];
        const correct = choice === m.quiz.a;
        if (correct) set((s) => ({ quizRight: s.quizRight + 1 }));
        set({ active: { ...a, quizChoice: choice, status: 'running' } });
        get().completeMission({ quizCorrect: correct });
      },
      failMission: (reason) => {
        const a = get().active; if (!a) return;
        set({ active: null, result: { id: a.id, success: false, reason, reasonCode: reason } });
      },
      completeMission: (extra = {}) => {
        const s = get(); const a = s.active; if (!a) return;
        const m = MISSION_BY_ID[a.id];
        const elapsed = (performance.now() - a.startTime) / 1000;
        const hits = vehicle.hits - a.hitsAtStart;
        let stars;
        if (m.timeLimit) {
          const rem = (m.timeLimit - elapsed) / m.timeLimit;
          stars = rem >= 0.3 ? 3 : rem >= 0.12 ? 2 : 1;
        } else {
          stars = elapsed <= m.par ? 3 : elapsed <= m.par * 1.7 ? 2 : 1;
        }
        if (m.maxHits != null) stars = Math.min(stars, hits === 0 ? 3 : 2);
        if (m.kind === 'quiz') stars = extra.quizCorrect ? Math.max(2, stars) : 1;
        const prev = s.progress[m.id];
        const first = !prev;
        const mult = first ? 1 : prev.stars < stars ? 0.5 : 0.2;
        const starBonus = 1 + (stars - 1) * 0.25;
        const coins = Math.round((m.reward.coins * starBonus * mult + (extra.quizCorrect ? 100 : 0)) / 5) * 5;
        const xp = Math.round(m.reward.xp * starBonus * (first ? 1 : 0.3));
        const timeBonus = m.timeLimit ? Math.max(0, m.timeLimit - elapsed) * 40 : Math.max(0, m.par - elapsed) * 25;
        const score = Math.round(stars * 1000 + timeBonus + m.difficulty * 250 - hits * 100 + (extra.quizCorrect ? 500 : 0));
        const best = prev ? Math.min(prev.best, elapsed) : elapsed;
        const progress = {
          ...s.progress,
          [m.id]: { stars: Math.max(stars, prev?.stars || 0), best, score: Math.max(score, prev?.score || 0), at: Date.now() },
        };
        const itemKey = `item:${m.id}`;
        const collectibles = m.reward.item && !s.collectibles.includes(itemKey) ? [...s.collectibles, itemKey] : s.collectibles;
        const discovered = s.discovered.includes(m.gov) ? s.discovered : [...s.discovered, m.gov];
        const beforeDone = Object.keys(s.progress).length;
        set({
          progress, collectibles, discovered,
          coins: s.coins + coins, coinsEarned: s.coinsEarned + coins, xp: s.xp + xp,
          active: null,
          result: { id: m.id, success: true, stars, elapsed, coins, xp, score, hits, first, item: first ? m.reward.item : null, quizCorrect: extra.quizCorrect },
        });
        // unlock notifications
        const afterDone = Object.keys(progress).length;
        [...PAINTS, ...RIMS].forEach((p) => {
          if (p.unlock > beforeDone && p.unlock <= afterDone) get().toast(L('New unlock', 'عنصر جديد'), L(`${p.name} is now available in the Garage`, `${p.name} متاح الآن في المرآب`), 'unlock');
        });
        const lv0 = LEVELS(s.xp).level, lv1 = LEVELS(s.xp + xp).level;
        if (lv1 > lv0) get().toast(L(`Level ${lv1}`, `المستوى ${lv1}`), L('Your driver rank increased', 'ارتفعت رتبتك كسائق'), 'unlock');
        get().checkAchievements();
      },
      dismissResult: () => set({ result: null }),

      // ---------- traffic violations: fine (debt if unpaid), licence points, temporary restriction
      recordViolation: (v) => {
        const s = get();
        const paid = Math.min(s.coins, v.fine);
        let points = Math.max(0, s.licencePoints - v.points);
        let restrictionUntil = s.restrictionUntil || 0;
        if (points <= 6 && v.points > 0) { restrictionUntil = Date.now() + 60000; points = Math.min(12, points + 3); }
        set({ coins: s.coins - paid, fineDebt: (s.fineDebt || 0) + (v.fine - paid), licencePoints: points, restrictionUntil, violations: [v, ...(s.violations || [])].slice(0, 30) });
        const name = violationLabel(v.type);
        if (v.fine === 0 && v.warning) s.toast(L(`Warning · ${name}`, `تنبيه · ${name}`), L('Warning only, no fine this time', 'تنبيه فقط، دون خطيّة هذه المرّة'), 'accident');
        else if (v.fine > 0) s.toast(L(`Fine · ${name}`, `خطيّة · ${name}`), `${v.fine} ${DT()} · -${v.points} ${L('pts', 'نقاط')}${v.detail ? ' · ' + v.detail : ''}`, 'accident');
        if (restrictionUntil > Date.now() && restrictionUntil !== s.restrictionUntil) s.toast(L('Licence temporarily restricted', 'رخصة السياقة مقيّدة مؤقّتاً'), L('Speed limited to 50 km/h for 60 s', 'السرعة محدودة بـ 50 كم/س لمدّة 60 ث'), 'accident');
      },
      payDebt: () => set((s) => { const p = Math.min(s.coins, s.fineDebt || 0); return { coins: s.coins - p, fineDebt: (s.fineDebt || 0) - p }; }),

      // ---------- entrance monuments: reach it, photograph it, pick up the souvenir
      notePhoto: () => set((s) => ({ photoCount: (s.photoCount || 0) + 1 })),
      monumentStep: (gov, key) => {
        const s = get();
        const cur = s.monuments[gov] || {};
        if (cur[key] || cur.done) return;
        const m = MONUMENTS[gov], g = GOV_BY_ID[gov];
        const next = { ...cur, [key]: true };
        const patch = { monuments: { ...s.monuments, [gov]: next } };
        if (key === 'souvenir' && !s.collectibles.includes(`souvenir:${gov}`)) patch.collectibles = [...s.collectibles, `souvenir:${gov}`];
        set(patch);
        if (key === 'reached') s.toast(L('Monument reached', 'وصلت إلى النُّصب'), `${m.title} · ${g.name}`, 'discover');
        if (key === 'photo') s.toast(L('Photo saved to your album', 'حُفظت الصورة في ألبومك'), m.title, 'gps');
        if (key === 'souvenir') s.toast(L('Souvenir collected', 'تمّ جمع التذكار'), m.souvenir, 'unlock');
        if (next.reached && next.photo && next.souvenir) {
          const badge = `badge:${gov}`;
          const badgeName = L(`Badge: ${m.name} of ${g.name}`, `وسام ${m.name} في ${g.name}`);
          set((st) => ({
            monuments: { ...st.monuments, [gov]: { ...next, done: true } },
            coins: st.coins + 400, coinsEarned: st.coinsEarned + 400, xp: st.xp + 180,
            collectibles: st.collectibles.includes(badge) ? st.collectibles : [...st.collectibles, badge],
          }));
          s.toast(L('Monument quest complete', 'اكتملت مهمّة النُّصب'), `${m.title} · +400 ${DT()} · +180 ${L('XP', 'خبرة')} · ${badgeName}`, 'achievement');
        }
        get().checkAchievements();
      },

      checkAchievements: () => {
        const s = get();
        const snap = progressSnapshot(s);
        const newly = ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.test(snap));
        if (!newly.length) return;
        set({ achievements: [...s.achievements, ...newly.map((a) => a.id)] });
        newly.forEach((a) => get().toast(L('Achievement unlocked', 'إنجاز جديد'), `${a.name} · ${a.desc}`, 'achievement'));
      },
      resetProgress: () => set({
        progress: {}, coins: 0, coinsEarned: 0, xp: 0, discovered: ['tunis'], achievements: [], collectibles: [],
        quizRight: 0, topSpeed: 0, km: 0, car: DEFAULT_CAR, active: null, result: null, monuments: {}, photoCount: 0,
        documents: { cin: 3650, insurance: 180, vt: 365 }, licencePoints: 12, fineDebt: 0, violations: [], restrictionUntil: 0,
      }),
    }),
    {
      name: 'carthago-save-v1',
      storage: createJSONStorage(() => {
        try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch { return sessionStorage; }
      }),
      partialize: (s) => ({
        progress: s.progress, coins: s.coins, coinsEarned: s.coinsEarned, xp: s.xp, discovered: s.discovered,
        achievements: s.achievements, collectibles: s.collectibles, quizRight: s.quizRight, topSpeed: s.topSpeed,
        km: s.km, settings: s.settings, car: s.car, speedMode: s.speedMode, monuments: s.monuments, photoCount: s.photoCount,
        documents: s.documents, licencePoints: s.licencePoints, fineDebt: s.fineDebt, violations: s.violations, papers: s.papers, purchases: s.purchases, tickets: s.tickets,
        fines: s.fines, phoneMsgs: s.phoneMsgs, look: s.look, carCare: s.carCare,
      }),
      merge: (persisted, current) => ({
        ...current, ...persisted,
        collectibles: migrateCollectibles(persisted?.collectibles || current.collectibles),
        settings: { ...DEFAULT_SETTINGS, ...(persisted?.settings || {}) },
        // older saves get the black Wallyscar once; their papers are re-issued for its chassis
        car: persisted?.car && !persisted.car.v2 ? { ...DEFAULT_CAR, reissue: true } : { ...DEFAULT_CAR, ...(persisted?.car || {}) },
      }),
    }
  )
);

export const missionDone = (s, id) => !!s.progress[id];
