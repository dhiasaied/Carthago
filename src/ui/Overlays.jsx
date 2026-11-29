import { useLayoutEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { useGame } from '../store/useGame.js';
import { MISSION_BY_ID, MISSIONS_BY_GOV, CATEGORIES, TOTAL_MISSIONS } from '../data/missions.js';
import { Emblem } from './Logo.jsx';
import { Icon, TOAST_ICONS, CAT_ICONS } from './icons.jsx';
import { Car, ChevronRight, ChevronLeft, Map as MapIcon, Flag, ArrowUp, Star, CircleCheck, CircleX, Gift, RotateCcw, BookOpen } from 'lucide-react';
import { L, isAr, DT } from '../i18n/core.js';
import { LangSwitch } from './TopNav.jsx';

const Fwd = () => (isAr() ? ChevronLeft : ChevronRight);

export function Hero() {
  const ref = useRef();
  const setHero = useGame((s) => s.setHero);
  const openPanel = useGame((s) => s.openPanel);
  const done = useGame((s) => Object.keys(s.progress).length);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.hero-anim', { y: 26, opacity: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out' });
    }, ref);
    return () => ctx.revert();
  }, []);
  return (
    <div className="hero" ref={ref}>
      <div className="hero-inner">
        <div className="hero-anim hero-emblem"><Emblem size={92} /></div>
        <div className="hero-anim hero-kicker">{L('AN INTERACTIVE JOURNEY ACROSS TUNISIA', 'رحلة تفاعلية عبر تونس')}</div>
        <h1 className="hero-anim">{L('CARTHAGO', 'قرطاج')}</h1>
        <div className="hero-anim hero-ar">{L('Discover Tunisia · اكتشف تونس', 'اكتشف تونس · CARTHAGO')}</div>
        <p className="hero-anim">
          {L(`Drive a hand-built GT in the colours of the Tunisian flag, from the blue doors of Sidi Bou Said to the arches of El Jem and the dunes of the Sahara. 24 governorates and ${TOTAL_MISSIONS} missions are waiting.`,
            `قُد سيارة GT مصنوعة يدوياً بألوان العلم التونسي، من الأبواب الزرقاء في سيدي بوسعيد إلى أقواس الجم وكثبان الصحراء. 24 ولاية و${TOTAL_MISSIONS} مهمّة في انتظارك.`)}
        </p>
        <div className="hero-anim hero-lang"><LangSwitch /></div>
        <div className="hero-anim hero-btns">
          <button className="btn primary lg" onClick={() => setHero(false)}><Icon as={Car} size={18} />{done ? L('Continue driving', 'واصل القيادة') : L('Start driving', 'ابدأ القيادة')}<Icon as={Fwd()} size={18} /></button>
          <button className="btn lg" onClick={() => openPanel('map')}><Icon as={MapIcon} size={18} />{L('Explore the map', 'استكشف الخريطة')}</button>
          <button className="btn ghost lg" onClick={() => openPanel('missions')}><Icon as={Flag} size={18} />{L('Missions', 'المهام')}</button>
        </div>
        <div className="hero-anim hero-hint">{L('Press', 'اضغط')} <kbd>W</kbd> {L('or', 'أو')} <kbd><Icon as={ArrowUp} size={12} /></kbd> {L('to drive', 'للقيادة')} · {done}/{TOTAL_MISSIONS} {L('missions completed', 'مهمّة منجزة')}</div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}><Icon as={TOAST_ICONS[t.kind] || TOAST_ICONS.info} size={20} className="toast-ic" /><div><b>{t.title}</b>{t.body && <span>{t.body}</span>}</div></div>
      ))}
    </div>
  );
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;

const REASONS = () => ({ time: L('Time ran out.', 'نفد الوقت.'), hits: L('Too many collisions.', 'اصطدامات كثيرة.'), cancel: L('Mission abandoned.', 'تمّ الانسحاب من المهمّة.'), accident: L('Your car was wrecked in an accident.', 'تحطّمت سيارتك في حادث.') });

export function ResultModal() {
  const r = useGame((s) => s.result);
  const dismiss = useGame((s) => s.dismissResult);
  const start = useGame((s) => s.startMission);
  const openPanel = useGame((s) => s.openPanel);
  const progress = useGame((s) => s.progress);
  const ref = useRef();
  useLayoutEffect(() => {
    if (!r || !ref.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.res-card', { scale: 0.9, opacity: 0, duration: 0.45, ease: 'back.out(1.6)' });
      gsap.from('.res-star', { scale: 0, rotate: -90, duration: 0.5, stagger: 0.15, delay: 0.2, ease: 'back.out(2)' });
    }, ref);
    return () => ctx.revert();
  }, [r]);
  if (!r) return null;
  const m = MISSION_BY_ID[r.id];
  const list = MISSIONS_BY_GOV[m.gov];
  const next = list.find((x) => !progress[x.id] && x.id !== m.id) || list[(m.n) % 20];
  return (
    <div className="modal" ref={ref}>
      <div className={`res-card ${r.success ? 'ok' : 'fail'}`}>
        <div className="kicker"><Icon as={CAT_ICONS[m.category]} size={13} />{CATEGORIES[m.category].label} · {m.govName}</div>
        <h2>{r.success ? L('Mission complete', 'اكتملت المهمّة') : L('Mission failed', 'فشلت المهمّة')}</h2>
        <div className="res-title">{m.title}</div>
        {r.success ? (
          <>
            <div className="res-stars">{[0, 1, 2].map((i) => <span key={i} className={`res-star ${i < r.stars ? 'on' : ''}`}><Star size={52} strokeWidth={1.5} fill={i < r.stars ? 'currentColor' : 'none'} /></span>)}</div>
            <div className="res-grid">
              <div><small>{L('Time', 'الوقت')}</small><b>{fmt(r.elapsed)}</b></div>
              <div><small>{L('Score', 'النقاط')}</small><b>{r.score.toLocaleString('en-US')}</b></div>
              <div><small>{L('Dinars', 'دينار')}</small><b className="gold">+{r.coins}</b></div>
              <div><small>{L('XP', 'خبرة')}</small><b>+{r.xp}</b></div>
            </div>
            {r.quizCorrect != null && <div className={`res-quiz ${r.quizCorrect ? 'ok' : ''}`}>{r.quizCorrect ? <><Icon as={CircleCheck} size={16} />{L('Correct answer', 'إجابة صحيحة')} · +100 {DT()} {L('bonus', 'مكافأة')}</> : <><Icon as={CircleX} size={16} />{L('Wrong answer', 'إجابة خاطئة')}</>}</div>}
            {r.item && <div className="res-item"><Icon as={Gift} size={16} />{L('Unlocked', 'فُتح')}: {m.reward.item || r.item}</div>}
            {!r.first && <div className="muted">{L('Replay rewards are reduced.', 'مكافآت إعادة اللعب مخفّضة.')}</div>}
          </>
        ) : <p className="res-reason">{r.reasonCode ? REASONS()[r.reasonCode] || r.reason : r.reason}</p>}
        <div className="btn-row center">
          <button className="btn" onClick={() => start(m.id)}><Icon as={RotateCcw} size={16} />{L('Retry', 'أعد المحاولة')}</button>
          {next && <button className="btn primary" onClick={() => start(next.id)}>{L('Next', 'التالية')}: {next.title}<Icon as={Fwd()} size={16} /></button>}
          <button className="btn ghost" onClick={() => { dismiss(); openPanel('missions'); }}>{L('All missions', 'كلّ المهام')}</button>
          <button className="btn ghost" onClick={dismiss}>{L('Free drive', 'قيادة حرّة')}</button>
        </div>
      </div>
    </div>
  );
}

export function QuizModal() {
  const active = useGame((s) => s.active);
  const answer = useGame((s) => s.answerQuiz);
  const m = active ? MISSION_BY_ID[active.id] : null;
  const order = useMemo(() => {
    if (!m?.quiz) return [];
    const seed = [...m.id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7);
    return m.quiz.options.map((o, i) => ({ o, i, k: Math.sin(seed + i * 99) })).sort((a, b) => a.k - b.k);
  }, [m]);
  if (!active || active.status !== 'quiz' || !m) return null;
  return (
    <div className="modal">
      <div className="res-card quiz">
        <div className="kicker"><Icon as={BookOpen} size={13} />{L('Cultural guide', 'المرشد الثقافي')} · {m.destination}</div>
        <h2>{m.title}</h2>
        <p className="fact">{m.fact}</p>
        <div className="q">{m.quiz.q}</div>
        <div className="opts">
          {order.map(({ o, i }) => <button key={i} className="btn" onClick={() => answer(i)}>{o}</button>)}
        </div>
      </div>
    </div>
  );
}
