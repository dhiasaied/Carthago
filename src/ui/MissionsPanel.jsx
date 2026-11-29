import { useEffect, useMemo, useRef, useState } from 'react';
import Panel from './Panel.jsx';
import { useGame } from '../store/useGame.js';
import { GOVERNORATES, GOV_BY_ID } from '../data/governorates.js';
import { MISSIONS_BY_GOV, CATEGORIES, DIFFICULTY } from '../data/missions.js';
import { MONUMENTS } from '../data/monuments.js';
import { SITE_BY_GOV } from '../data/monumentSites.js';
import { Icon, CAT_ICONS, SPECIALTY_ICONS, Stars } from './icons.jsx';
import { Timer, Gift, RotateCcw, Play, Medal, BadgeCheck, Navigation, Coins, Award } from 'lucide-react';
import { L, isAr, DT, KM, M } from '../i18n/core.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;


function Card({ m, p, onPlay }) {
  const [open, setOpen] = useState(false);
  const cat = CATEGORIES[m.category];
  return (
    <article className={`mcard ${p ? 'done' : ''}`} style={{ '--cat': cat.color }}>
      <div className="mc-top">
        <span className="mc-n">#{String(m.n).padStart(2, '0')}</span>
        <span className="mc-cat"><Icon as={CAT_ICONS[m.category]} size={14} />{cat.label}</span>
        {p ? <Stars n={p.stars} /> : <span className="mc-new">{L('NEW', 'جديدة')}</span>}
      </div>
      <h3>{m.title}</h3>
      <p className={open ? '' : 'clamp'}>{m.description}</p>
      {open && (
        <div className="mc-detail">
          <div><small>{L('Start', 'الانطلاق')}</small>{m.start.label}</div>
          <div><small>{L('Destination', 'الوجهة')}</small>{m.destination}</div>
          <ul>{m.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
          {p && <div className="mc-best">{L('Best', 'الأفضل')}: {fmt(p.best)} · {L('Score', 'النقاط')} {p.score.toLocaleString('en-US')}</div>}
        </div>
      )}
      <div className="mc-meta">
        <span className={`diff d${m.difficulty}`}><span className="dots">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= m.difficulty ? 'on' : ''} />)}</span>{DIFFICULTY[m.difficulty]}</span>
        <span>{m.distance > 1000 ? `${(m.distance / 1000).toFixed(1)} ${KM()}` : `${m.distance} ${M()}`}</span>
        {m.timeLimit && <span><Icon as={Timer} size={13} />{fmt(m.timeLimit)}</span>}
      </div>
      <div className="mc-reward">
        <span><Icon as={Coins} size={13} className="gold" />{m.reward.coins} <b className="gold">{DT()}</b></span>
        <span><Icon as={Award} size={13} />{m.reward.xp} {L('XP', 'خبرة')}</span>
        {m.reward.item && <span className="item" title={m.reward.item}><Icon as={Gift} size={13} />{m.reward.item}</span>}
      </div>
      <div className="mc-actions">
        <button className="btn ghost sm" onClick={() => setOpen((o) => !o)}>{open ? L('Less', 'أقلّ') : L('Details', 'التفاصيل')}</button>
        <button className="btn primary sm" onClick={() => onPlay(m.id)}>{p ? <><Icon as={RotateCcw} size={14} />{L('Replay', 'إعادة اللعب')}</> : <><Icon as={Play} size={14} />{L('Play', 'العب')}</>}</button>
      </div>
    </article>
  );
}

function MonumentQuest({ gov }) {
  const pr = useGame((s) => s.monuments[gov] || {});
  const setGps = useGame((s) => s.setGps);
  const closePanel = useGame((s) => s.closePanel);
  const m = MONUMENTS[gov], st = SITE_BY_GOV[gov];
  const n = ['reached', 'photo', 'souvenir'].filter((k) => pr[k]).length;
  return (
    <article className={`mquest ${pr.done ? 'done' : ''}`}>
      <div className="mq-ic"><Icon as={SPECIALTY_ICONS[gov]} size={30} /></div>
      <div className="mq-body">
        <div className="kicker">{L('Special discovery · entrance monument', 'اكتشاف خاصّ · نُصب المدخل')}</div>
        <h3>{m.title}</h3>
        <p>{L(`Drive to the entrance of the governorate, stop to photograph the ${m.name.toLowerCase()} monument and collect the souvenir: ${m.souvenir}.`, `قُد إلى مدخل الولاية، وتوقّف لتصوير نُصب ${m.name} واجمع التذكار: ${m.souvenir}.`)}</p>
        <div className="mq-meta"><span>{n}/3 {L('steps', 'خطوات')}</span><span><Icon as={Coins} size={13} className="gold" />400 <b className="gold">{DT()}</b></span><span><Icon as={Award} size={13} />180 {L('XP', 'خبرة')}</span><span><Icon as={Medal} size={13} />{L(`${m.name} badge`, `وسام ${m.name}`)}</span></div>
      </div>
      <button className="btn primary sm" onClick={() => { setGps({ x: st.souvenir.x, z: st.souvenir.z, name: m.title, gov, kind: 'monument' }); closePanel(); }}>{pr.done ? <><Icon as={BadgeCheck} size={14} />{L('Completed · GPS', 'مكتملة · GPS')}</> : <><Icon as={Navigation} size={14} />{L('Set GPS', 'ضبط GPS')}</>}</button>
    </article>
  );
}

export default function MissionsPanel() {
  const sel = useGame((s) => s.selectedGov);
  const selectGov = useGame((s) => s.selectGov);
  const progress = useGame((s) => s.progress);
  const filter = useGame((s) => s.missionFilter);
  const setFilter = useGame((s) => s.setMissionFilter);
  const start = useGame((s) => s.startMission);
  const g = GOV_BY_ID[sel];
  const list = useMemo(() => MISSIONS_BY_GOV[sel].filter((m) =>
    (filter.category === 'all' || m.category === filter.category) &&
    (filter.status === 'all' || (filter.status === 'done' ? progress[m.id] : !progress[m.id]))
  ), [sel, filter, progress]);
  const done = MISSIONS_BY_GOV[sel].filter((m) => progress[m.id]).length;
  const strip = useRef();
  useEffect(() => { strip.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [sel]);

  return (
    <Panel title={L(`${g.name} Missions`, `مهام ${g.name}`)} kicker={L(`${g.ar} · ${done}/20 completed`, `${g.en} · ${done}/20 منجزة`)} className="missions-panel">
      <div className="gov-strip" ref={strip}>
        {GOVERNORATES.map((x) => {
          const d = MISSIONS_BY_GOV[x.id].filter((m) => progress[m.id]).length;
          return (
            <button key={x.id} className={x.id === sel ? 'on' : ''} onClick={() => selectGov(x.id)}>
              {x.name}<span className={isAr() ? 'en' : 'ar'}>{isAr() ? x.en : x.ar}</span><i style={{ width: `${(d / 20) * 100}%` }} />
            </button>
          );
        })}
      </div>
      <div className="filters">
        <button className={filter.category === 'all' ? 'on' : ''} onClick={() => setFilter({ category: 'all' })}>{L('All', 'الكلّ')}</button>
        {Object.entries(CATEGORIES).map(([id, c]) => (
          <button key={id} className={filter.category === id ? 'on' : ''} onClick={() => setFilter({ category: id })} style={{ '--cat': c.color }}><Icon as={CAT_ICONS[id]} size={13} />{c.label}</button>
        ))}
        <select value={filter.status} onChange={(e) => setFilter({ status: e.target.value })} aria-label={L('Status filter', 'تصفية الحالة')}>
          <option value="all">{L('All status', 'كلّ الحالات')}</option><option value="todo">{L('Not completed', 'غير منجزة')}</option><option value="done">{L('Completed', 'منجزة')}</option>
        </select>
      </div>
      <MonumentQuest gov={sel} />
      <div className="mgrid stagger" key={sel + filter.category + filter.status}>
        {list.map((m) => <Card key={m.id} m={m} p={progress[m.id]} onPlay={start} />)}
        {!list.length && <div className="empty">{L('No missions match this filter.', 'لا توجد مهام تطابق هذا التصفية.')}</div>}
      </div>
    </Panel>
  );
}
