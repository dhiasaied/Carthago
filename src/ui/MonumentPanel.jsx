import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useMon, startCinematic, endCinematic, startInspect, stopInspect, takePhoto, loadPhotos } from '../game/monuments.js';
import { MONUMENTS } from '../data/monuments.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { useGame } from '../store/useGame.js';
import { Icon, SPECIALTY_ICONS } from './icons.jsx';
import { SkipForward, X, CircleCheck, Circle, BadgeCheck, Medal, Camera, Car, ScanEye, Clapperboard, Download } from 'lucide-react';
import { L, isAr, DT } from '../i18n/core.js';

const TABS = () => [['history', L('History', 'التاريخ')], ['importance', L('Local importance', 'الأهمّية المحلّية')], ['heritage', L('Cultural heritage', 'التراث الثقافي')]];

function Cinematic({ gov }) {
  const ref = useRef();
  const m = MONUMENTS[gov], g = GOV_BY_ID[gov];
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.cine-bar', { scaleY: 0 }, { scaleY: 1, duration: 0.6, ease: 'power3.out' });
      gsap.fromTo('.cine-title > *', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, stagger: 0.15, delay: 0.5, ease: 'power3.out' });
    }, ref);
    const skip = (e) => { if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') endCinematic(); };
    window.addEventListener('keydown', skip);
    return () => { ctx.revert(); window.removeEventListener('keydown', skip); };
  }, [gov]);
  return (
    <div className="cine" ref={ref}>
      <div className="cine-bar top" /><div className="cine-bar bottom" />
      <div className="cine-title">
        <span className="kicker">{L(`Entrance of ${g.en} · ${g.ar}`, `مدخل ولاية ${g.ar}`)}</span>
        <h2>{m.title}</h2>
        <span className="cine-ar">{isAr() ? m.specialty : m.ar}</span>
      </div>
      <button className="btn ghost cine-skip" onClick={endCinematic}>{L('Skip', 'تخطّي')}<Icon as={SkipForward} size={15} /></button>
    </div>
  );
}

export default function MonumentPanel() {
  const near = useMon((s) => s.near);
  const cinematic = useMon((s) => s.cinematic);
  const inspect = useMon((s) => s.inspect);
  const hidden = useMon((s) => s.hidden);
  const flash = useMon((s) => s.flash);
  const lastPhoto = useMon((s) => s.lastPhoto);
  const prog = useGame((s) => (near ? s.monuments[near] || {} : {}));
  const [tab, setTab] = useState('history');
  const panel = useRef();
  const fl = useRef();

  useEffect(() => {
    if (!flash || !fl.current) return;
    gsap.fromTo(fl.current, { opacity: 0.95 }, { opacity: 0, duration: 0.7, ease: 'power2.out' });
  }, [flash]);
  useLayoutEffect(() => {
    if (panel.current) gsap.fromTo(panel.current, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
  }, [near, hidden === near]);

  const gov = cinematic || near;
  return (
    <>
      <div className="photo-flash" ref={fl} />
      {cinematic && <Cinematic gov={cinematic} />}
      {gov && !cinematic && hidden !== gov && (() => {
        const m = MONUMENTS[gov], g = GOV_BY_ID[gov];
        const steps = [['reached', L('Reach the monument', 'صِل إلى النُّصب')], ['photo', L('Take a photo (stop the car)', 'التقط صورة (أوقف السيارة)')], ['souvenir', L(`Collect the souvenir: ${m.souvenir}`, `اجمع التذكار: ${m.souvenir}`)]];
        return (
          <section className="mon-panel" ref={panel}>
            <header>
              <div>
                <div className="kicker"><Icon as={SPECIALTY_ICONS[gov]} size={13} />{L('Entrance monument', 'نُصب المدخل')} · {g.name}</div>
                <h3>{m.title}</h3>
                <div className="mon-spec">{m.name}{!isAr() && <> · <span className="ar">{m.ar}</span></>}</div>
              </div>
              <button className="x" onClick={() => { stopInspect(); useMon.setState({ hidden: gov }); }} aria-label={L('Close', 'إغلاق')}><Icon as={X} size={16} /></button>
            </header>
            <div className="mon-tabs">
              {TABS().map(([id, l]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>)}
            </div>
            <p className="mon-text">{m[tab]}</p>
            <ul className="mon-quest">
              {steps.map(([k, l]) => <li key={k} className={prog[k] ? 'ok' : ''}><Icon as={prog[k] ? CircleCheck : Circle} size={14} />{l}</li>)}
              <li className={prog.done ? 'ok gold' : 'gold'}><Icon as={prog.done ? BadgeCheck : Medal} size={14} />{L('Reward', 'المكافأة')}: 400 {DT()} · 180 {L('XP', 'خبرة')} · {L(`${m.name} badge`, `وسام ${m.name}`)}</li>
            </ul>
            <div className="mon-actions">
              <button className="btn primary sm" onClick={() => takePhoto(gov)}><Icon as={Camera} size={15} />{L('Take photo', 'التقط صورة')}</button>
              <button className="btn sm" onClick={() => (inspect ? stopInspect() : startInspect(gov))}>{inspect ? <><Icon as={Car} size={15} />{L('Back to car', 'العودة إلى السيارة')}</> : <><Icon as={ScanEye} size={15} />{L('Inspect statue', 'تأمّل التمثال')}</>}</button>
              <button className="btn ghost sm" onClick={() => startCinematic(gov)}><Icon as={Clapperboard} size={15} />{L('Replay', 'إعادة')}</button>
              {lastPhoto && <a className="btn ghost sm" href={lastPhoto} download={`carthago-${gov}.jpg`}><Icon as={Download} size={15} />{L('Last photo', 'آخر صورة')}</a>}
            </div>
            {inspect && <div className="mon-hint">{L('Steer left / right to orbit · throttle / brake to zoom', 'وجّه يميناً / يساراً للدوران · الوقود / الفرامل للتكبير')}</div>}
          </section>
        );
      })()}
    </>
  );
}

export function PhotoAlbum() {
  const [photos] = useState(loadPhotos);
  if (!photos.length) return <span className="muted">{L('Stop at an entrance monument and press “Take photo” to start your album.', 'توقّف عند نُصب مدخل واضغط «التقط صورة» لتبدأ ألبومك.')}</span>;
  return (
    <div className="album">
      {photos.map((p, i) => (
        <a key={i} href={p.url} download={`carthago-${p.gov}-${i}.jpg`} title={MONUMENTS[p.gov]?.title || p.title}>
          <img src={p.url} alt={MONUMENTS[p.gov]?.title || p.title} loading="lazy" />
          <span>{MONUMENTS[p.gov]?.title || p.title}</span>
        </a>
      ))}
    </div>
  );
}
