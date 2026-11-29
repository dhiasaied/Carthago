// The player's mobile phone: radar fines arrive as notifications, the Fines app shows the full record
// (radar location, posted limit, measured speed, registration, amount) with payment, and the Profile
// app shows the driver's identity and licence points.
import { useEffect, useState } from 'react';
import { useGame } from '../store/useGame.js';
import { L, DT, KMH, isAr, fmtDate } from '../i18n/core.js';
import { Icon } from './icons.jsx';
import { Smartphone, X, Gauge, MessageSquare, ReceiptText, IdCard, CircleCheck, Siren, ChevronLeft, ChevronRight, MapPin, Wallet } from 'lucide-react';
import { payFine, payAllFines, unpaidTotal, RADAR_TOLERANCE, SPEED_PENALTIES } from '../game/fines.js';
import { ensurePapers } from '../game/papers.js';
import { MODELS } from '../three/fleet.js';

const time = (t) => new Date(t).toLocaleTimeString(isAr() ? 'ar-TN' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const when = (t) => `${fmtDate(new Date(t))} · ${time(t)}`;
const modelName = (k) => (k === 'gt' ? 'CARTHAGO GT' : MODELS[k] ? L(MODELS[k].name[0], MODELS[k].name[1]) : k);
const tr = (pair) => (Array.isArray(pair) ? L(pair[0], pair[1]) : pair);

function FineCard({ f, open, onOpen }) {
  return (
    <div className={`ph-fine ${f.paid ? 'paid' : ''} ${open ? 'open' : ''}`}>
      <button className="ph-fine-head" onClick={onOpen}>
        <span className="ph-ic"><Icon as={Gauge} size={18} /></span>
        <span className="ph-fine-t"><b>{L('Speeding · radar', 'تجاوز السرعة · رادار')}</b><small>{tr(f.place)} · {when(f.at)}</small></span>
        <span className="ph-amt">{f.fine} {DT()}</span>
      </button>
      {open && (
        <div className="ph-fine-body">
          <dl>
            <div><dt>{L('Radar location', 'موقع الرادار')}</dt><dd>{tr(f.place)}</dd></div>
            <div><dt>{L('Road', 'الطريق')}</dt><dd>{tr(f.road)}</dd></div>
            <div><dt>{L('Posted limit', 'السرعة القصوى')}</dt><dd>{f.limit} {KMH()}</dd></div>
            <div><dt>{L('Measured speed', 'السرعة المسجّلة')}</dt><dd className="bad">{f.speed} {KMH()}</dd></div>
            <div><dt>{L('Excess', 'التجاوز')}</dt><dd>+{f.excess} {KMH()}</dd></div>
            <div><dt>{L('Registration', 'رقم التسجيل')}</dt><dd><span className="plate-inline">{f.plate}</span></dd></div>
            <div><dt>{L('Vehicle', 'العربة')}</dt><dd>{modelName(f.model)}</dd></div>
            {f.owner && <div><dt>{L('Holder', 'صاحب العربة')}</dt><dd>{tr(f.owner)}</dd></div>}
            <div><dt>{L('Licence points', 'نقاط الرخصة')}</dt><dd>-{f.points}</dd></div>
            <div><dt>{L('Reference', 'المرجع')}</dt><dd className="mono">{f.id}</dd></div>
            <div><dt>{L('Fine', 'الخطيّة')}</dt><dd className="bad">{f.fine} {DT()}</dd></div>
          </dl>
          {f.paid ? <div className="ph-paid"><Icon as={CircleCheck} size={16} />{L(`Paid · ${when(f.paidAt)}`, `مدفوعة · ${when(f.paidAt)}`)}</div>
            : <button className="btn primary" onClick={() => payFine(f.id)}><Icon as={Wallet} size={16} />{L(`Pay ${f.fine} DT`, `ادفع ${f.fine} د.ت`)}</button>}
        </div>
      )}
    </div>
  );
}

function FinesApp({ focus }) {
  const fines = useGame((s) => s.fines) || [];
  const coins = useGame((s) => s.coins);
  const [open, setOpen] = useState(focus || fines[0]?.id || null);
  const due = unpaidTotal(fines);
  const [tab, setTab] = useState('due');
  const list = fines.filter((f) => (tab === 'due' ? !f.paid : f.paid));
  return (
    <div className="ph-app">
      <div className="ph-summary">
        <div><small>{L('To pay', 'للدفع')}</small><b>{due} {DT()}</b></div>
        <div><small>{L('Balance', 'الرصيد')}</small><b>{coins.toLocaleString('en-US')} {DT()}</b></div>
        <button className="btn primary sm" disabled={!due} onClick={payAllFines}>{L('Pay all', 'ادفع الكلّ')}</button>
      </div>
      <div className="ph-tabs">
        <button className={tab === 'due' ? 'on' : ''} onClick={() => setTab('due')}>{L('Unpaid', 'غير مدفوعة')} ({fines.filter((f) => !f.paid).length})</button>
        <button className={tab === 'paid' ? 'on' : ''} onClick={() => setTab('paid')}>{L('History', 'السجلّ')} ({fines.filter((f) => f.paid).length})</button>
      </div>
      <div className="ph-list">
        {list.length ? list.map((f) => <FineCard key={f.id} f={f} open={open === f.id} onOpen={() => setOpen(open === f.id ? null : f.id)} />)
          : <p className="ph-empty">{tab === 'due' ? L('No fines to pay. Drive safely.', 'لا خطايا للدفع. سُق بأمان.') : L('No paid fines yet.', 'لا خطايا مدفوعة بعد.')}</p>}
      </div>
      <details className="ph-rules">
        <summary>{L('How fines are calculated', 'كيف تُحتسب الخطايا')}</summary>
        <p>{L(`Radars compare your speed with the limit posted at that spot. A ${RADAR_TOLERANCE} km/h margin applies.`, `يقارن الرادار سرعتك بالسرعة القصوى المعلّقة في ذلك المكان، مع هامش ${RADAR_TOLERANCE} كم/س.`)}</p>
        <ul>{SPEED_PENALTIES.map((t, i) => <li key={i}>{i === SPEED_PENALTIES.length - 1 ? L(`over ${SPEED_PENALTIES[i - 1].upTo} km/h`, `أكثر من ${SPEED_PENALTIES[i - 1].upTo} كم/س`) : L(`up to +${t.upTo} km/h`, `حتّى +${t.upTo} كم/س`)}: {t.fine} {DT()} · -{t.points} {L('pts', 'نقاط')}</li>)}</ul>
      </details>
    </div>
  );
}

function MessagesApp({ openFine }) {
  const msgs = useGame((s) => s.phoneMsgs) || [];
  const fines = useGame((s) => s.fines) || [];
  return (
    <div className="ph-app ph-list">
      {msgs.length ? msgs.map((m) => {
        const f = fines.find((x) => x.id === m.fine);
        if (!f) return null;
        return (
          <button key={m.id} className={`ph-msg ${m.read ? '' : 'unread'}`} onClick={() => openFine(f.id)}>
            <span className="ph-ic red"><Icon as={Siren} size={16} /></span>
            <span className="ph-msg-t">
              <b>{L('Speed camera', 'رادار السرعة')}<i>{time(m.at)}</i></b>
              <small>{L(`${f.speed} km/h in a ${f.limit} zone · ${tr(f.place)} · ${f.plate} · fine ${f.fine} DT`, `${f.speed} كم/س في منطقة ${f.limit} · ${tr(f.place)} · ${f.plate} · خطيّة ${f.fine} د.ت`)}</small>
            </span>
          </button>
        );
      }) : <p className="ph-empty">{L('No messages.', 'لا رسائل.')}</p>}
    </div>
  );
}

function ProfileApp() {
  const p = useGame((s) => s.papers) || ensurePapers();
  const pts = useGame((s) => s.licencePoints);
  const car = useGame((s) => s.car?.model || 'gt');
  const P = p.person;
  return (
    <div className="ph-app">
      <div className="ph-id">
        <b>{L(`${P.first[0]} ${P.surname[0]}`, `${P.first[1]} ${P.surname[1]}`)}</b>
        <small>{L('National ID card', 'بطاقة التعريف الوطنية')} · {P.cin}</small>
      </div>
      <dl>
        <div><dt>{L('Surname', 'اللقب')}</dt><dd>{L(P.surname[0], P.surname[1])}</dd></div>
        <div><dt>{L('First name', 'الاسم')}</dt><dd>{L(P.first[0], P.first[1])}</dd></div>
        <div><dt>{L('Date of birth', 'تاريخ الولادة')}</dt><dd>{P.birth.split('-').reverse().join('/')}</dd></div>
        <div><dt>{L('Place of birth', 'مكان الولادة')}</dt><dd>{L(P.birthPlace[0], P.birthPlace[1])}</dd></div>
        <div><dt>{L('Licence points', 'نقاط رخصة السياقة')}</dt><dd>{pts} / 12</dd></div>
        <div><dt>{L('Vehicle', 'العربة')}</dt><dd>{modelName(car)}</dd></div>
        <div><dt>{L('Registration', 'رقم التسجيل')}</dt><dd><span className="plate-inline">{`${p.plate.num} تونس ${p.plate.series}`}</span></dd></div>
      </dl>
    </div>
  );
}

export default function Phone() {
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState('home');
  const [focus, setFocus] = useState(null);
  const [banner, setBanner] = useState(null);
  const msgs = useGame((s) => s.phoneMsgs) || [];
  const fines = useGame((s) => s.fines) || [];
  const unread = msgs.filter((m) => !m.read).length;
  useEffect(() => {
    let tm;
    const on = (e) => { setBanner(e.detail.fine); clearTimeout(tm); tm = setTimeout(() => setBanner(null), 7000); };
    window.addEventListener('carthago-phone', on);
    return () => { window.removeEventListener('carthago-phone', on); clearTimeout(tm); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e) => { if (e.code === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  const markRead = () => useGame.setState((s) => ({ phoneMsgs: (s.phoneMsgs || []).map((m) => ({ ...m, read: true })) }));
  const go = (a) => { setApp(a); if (a === 'msgs' || a === 'fines') markRead(); };
  const openFine = (id) => { setFocus(id); setOpen(true); go('fines'); setBanner(null); };
  const Back = isAr() ? ChevronRight : ChevronLeft;
  const titles = { home: L('Phone', 'الهاتف'), msgs: L('Messages', 'الرسائل'), fines: L('Fines', 'الخطايا'), me: L('My ID', 'هويّتي') };
  return (
    <>
      <button className={`phone-btn ${unread ? 'ring' : ''}`} onClick={() => { setOpen((o) => !o); go(unread ? 'msgs' : 'home'); }} aria-label={L('Phone', 'الهاتف')} title={L('Phone', 'الهاتف')}>
        <Icon as={Smartphone} size={20} />{unread > 0 && <em>{unread}</em>}
      </button>
      {banner && !open && (
        <button className="phone-banner" onClick={() => openFine(banner.id)}>
          <span className="ph-ic red"><Icon as={Siren} size={18} /></span>
          <span><b>{L('Speed camera · fine', 'رادار السرعة · خطيّة')}</b>
            <small>{L(`${banner.speed} km/h (limit ${banner.limit}) · ${tr(banner.place)} · ${banner.plate} · ${banner.fine} DT`, `${banner.speed} كم/س (الحدّ ${banner.limit}) · ${tr(banner.place)} · ${banner.plate} · ${banner.fine} د.ت`)}</small></span>
        </button>
      )}
      {open && (
        <div className="phone-wrap" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="phone" role="dialog" aria-label={titles[app]}>
            <div className="ph-status"><span>{time(Date.now())}</span><span>TN 4G</span></div>
            <header>
              {app !== 'home' ? <button className="ph-back" onClick={() => go('home')} aria-label={L('Back', 'رجوع')}><Icon as={Back} size={18} /></button> : <span />}
              <b>{titles[app]}</b>
              <button className="ph-back" onClick={() => setOpen(false)} aria-label={L('Close', 'إغلاق')}><Icon as={X} size={18} /></button>
            </header>
            {app === 'home' && (
              <div className="ph-home">
                <button onClick={() => go('msgs')}><span className="ph-tile green"><Icon as={MessageSquare} size={24} />{unread > 0 && <em>{unread}</em>}</span>{titles.msgs}</button>
                <button onClick={() => go('fines')}><span className="ph-tile red"><Icon as={ReceiptText} size={24} />{fines.some((f) => !f.paid) && <em>{fines.filter((f) => !f.paid).length}</em>}</span>{titles.fines}</button>
                <button onClick={() => go('me')}><span className="ph-tile blue"><Icon as={IdCard} size={24} /></span>{titles.me}</button>
                <div className="ph-note"><Icon as={MapPin} size={14} />{L('Radar fines are sent here automatically.', 'تصلك خطايا الرادار هنا تلقائياً.')}</div>
              </div>
            )}
            {app === 'msgs' && <MessagesApp openFine={openFine} />}
            {app === 'fines' && <FinesApp key={focus} focus={focus} />}
            {app === 'me' && <ProfileApp />}
          </div>
        </div>
      )}
    </>
  );
}
