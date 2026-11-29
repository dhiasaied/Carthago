// Realistic renderings of the player's papers: Tunisian national ID card (front / back), motor insurance
// certificate and vehicle technical inspection certificate (ATTT). The ID card is Arabic, as the real one;
// English captions are added under each field when the interface is in English.
import { useState } from 'react';
import { L, isAr } from '../i18n/core.js';
import { dayToDate } from '../game/trafficControl.js';
import { insurerInfo, centreInfo, COVERAGES, COVERAGE_TEXT, BASE_DATE } from '../game/papers.js';
import { fmtDate } from '../i18n/core.js';
import { Icon } from './icons.jsx';
import { Check } from 'lucide-react';

const isoDate = (iso) => fmtDate(new Date(iso + 'T00:00:00Z'));
function rng(seed) { let s = seed >>> 0 || 3; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// identity photograph: a deterministic monochrome portrait
export function Portrait({ seed, female }) {
  const r = rng(seed);
  const skin = ['#c9a58a', '#b8906f', '#a77d5c', '#d6b394'][Math.floor(r() * 4)];
  const hair = ['#1c1714', '#2b211b', '#3a2a1f', '#4a3a2c'][Math.floor(r() * 4)];
  const jaw = 0.9 + r() * 0.15, beard = !female && r() < 0.4;
  return (
    <svg viewBox="0 0 100 125" className="portrait" aria-hidden="true">
      <rect width="100" height="125" fill="#dfe3e6" />
      <path d="M8 125 Q12 92 50 88 Q88 92 92 125 Z" fill={female ? '#3b4a5a' : '#2b3340'} />
      <rect x="42" y="72" width="16" height="20" fill={skin} />
      <ellipse cx="50" cy="52" rx={22 * jaw} ry="27" fill={skin} />
      {female ? <path d="M24 56 Q22 18 50 20 Q78 18 76 56 Q74 40 50 34 Q26 40 24 56 Z M24 56 Q20 80 30 90 L30 60 Z M76 56 Q80 80 70 90 L70 60 Z" fill={hair} />
        : <path d="M28 48 Q26 22 50 22 Q74 22 72 48 Q68 34 50 32 Q32 34 28 48 Z" fill={hair} />}
      <ellipse cx="41" cy="52" rx="3" ry="2" fill="#222" /><ellipse cx="59" cy="52" rx="3" ry="2" fill="#222" />
      <path d="M36 46 L46 45 M54 45 L64 46" stroke={hair} strokeWidth="2" />
      <path d="M50 54 L48 64 L52 64" stroke="#7a5a45" strokeWidth="1.2" fill="none" />
      <path d="M43 70 Q50 73 57 70" stroke="#6a4436" strokeWidth="1.6" fill="none" />
      {beard && <path d="M30 60 Q34 82 50 82 Q66 82 70 60 Q64 74 50 75 Q36 74 30 60 Z" fill={hair} opacity="0.85" />}
    </svg>
  );
}
// handwritten-looking signature
export function Signature({ seed, color = '#1b2a6b' }) {
  const r = rng(seed);
  let d = 'M4 26';
  for (let i = 0; i < 9; i++) d += ` Q${10 + i * 11} ${6 + r() * 30} ${14 + i * 11} ${14 + r() * 18}`;
  d += ` M${20 + r() * 20} 34 L${90 + r() * 20} ${26 + r() * 8}`;
  return <svg viewBox="0 0 120 40" className="signature" aria-hidden="true"><path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
// Tunisian flag + simplified national coat of arms
const Flag = () => (
  <svg viewBox="0 0 60 40" className="cin-flag" aria-hidden="true"><rect width="60" height="40" fill="#e70013" /><circle cx="30" cy="20" r="11" fill="#fff" /><circle cx="31.5" cy="20" r="8.2" fill="#e70013" /><circle cx="33.6" cy="20" r="6.6" fill="#fff" />
    <path d="M28.5 20 l6.2 -2 -3.8 5.3 0 -6.6 3.8 5.3z" fill="#e70013" /></svg>
);
const Arms = () => (
  <svg viewBox="0 0 40 48" className="cin-arms" aria-hidden="true">
    <circle cx="20" cy="6" r="4.5" fill="#e70013" /><circle cx="21" cy="6" r="3.4" fill="#fff" />
    <path d="M4 12 H36 V30 Q36 42 20 46 Q4 42 4 30 Z" fill="#f4d23a" stroke="#8a6a12" />
    <path d="M4 22 H36" stroke="#8a6a12" /><path d="M20 22 V44" stroke="#8a6a12" />
    <path d="M9 19 Q14 13 20 17 Q26 13 31 19 Z" fill="#1d63b0" /><path d="M10 35 L16 27 L18 37 Z" fill="#111" /><path d="M23 28 H31 M27 28 V36 M24 36 H30" stroke="#111" strokeWidth="1.4" />
  </svg>
);
const Stamp = ({ top, bottom, color, center }) => (
  <svg viewBox="0 0 120 120" className="stamp-svg" aria-hidden="true" style={{ color }}>
    <defs><path id={`c-${top.length}-${bottom.length}`} d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" /></defs>
    <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" strokeWidth="3" /><circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <text fontSize="11" fontWeight="800" fill="currentColor" letterSpacing="1.5"><textPath href={`#c-${top.length}-${bottom.length}`} startOffset="0">{top}</textPath></text>
    <text x="60" y="58" textAnchor="middle" fontSize="15" fontWeight="900" fill="currentColor">{center}</text>
    <text x="60" y="74" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor">{bottom}</text>
  </svg>
);
const BLANK = '—';
const Row = ({ ar, en, value, wide }) => (
  <div className={`pf ${wide ? 'wide' : ''}`}><span className="pf-l"><b className="ar">{ar}</b>{!isAr() && <i>{en}</i>}</span><span className="pf-v">{value}</span></div>
);

// ---- national identity card (front / back)
export function CinCard({ p, expires }) {
  const [back, setBack] = useState(false);
  const P = p.person;
  return (
    <div className="cin-wrap">
      <div className={`cin ${back ? 'back' : ''}`} dir="rtl" lang="ar">
        {!back ? (
          <>
            <header><Flag /><div className="cin-title"><span>الجمهورية التونسية</span><b>بطاقة التعريف الوطنية</b></div><Arms /></header>
            <div className="cin-body">
              <div className="cin-no">{P.cin}</div>
              <Row ar="اللقب" en="Surname" value={P.surname[1]} />
              <Row ar="الاسم" en="First name" value={P.first[1]} />
              <Row ar="بن" en={P.gender === 'F' ? 'Daughter of (father)' : 'Son of (father)'} value={P.father ? (P.grandfather ? `${P.father[1]} بن ${P.grandfather[1]}` : P.father[1]) : BLANK} />
              <Row ar="تاريخ الولادة" en="Date of birth" value={isoDate(P.birth)} />
              <Row ar="مكانها" en="Place of birth" value={P.birthPlace[1]} />
              {!isAr() && <div className="cin-latin" dir="ltr">{P.surname[0]} · {P.first[0]} · {isoDate(P.birth)} · {P.birthPlace[0]}</div>}
            </div>
            <div className="cin-photo"><Portrait seed={P.face} female={P.gender === 'F'} /></div>
          </>
        ) : (
          <>
            <div className="cin-body back">
              <Row ar="الأم" en="Mother (first name · surname)" value={P.motherFirst ? `${P.motherFirst[1]} ${P.motherSurname?.[1] || ''}` : BLANK} wide />
              <Row ar="الجنس" en="Gender" value={P.gender === 'F' ? 'أنثى' : 'ذكر'} />
              <Row ar="العنوان" en="Address" value={P.address ? P.address[1] : BLANK} wide />
              <Row ar="تاريخ الإصدار" en="Date of issue" value={dayToDate(P.issuedDay)} />
              <Row ar="صالحة إلى" en="Valid until" value={dayToDate(expires)} />
              <div className="cin-sig"><span className="ar">الإمضاء</span>{!isAr() && <i>Signature</i>}<Signature seed={P.sig} /></div>
            </div>
            <div className="cin-mrz" dir="ltr">IDTUN{P.cin}&lt;&lt;{P.surname[0].toUpperCase().replace(/ /g, '<')}&lt;&lt;{P.first[0].toUpperCase().replace(/ /g, '<')}&lt;&lt;&lt;&lt;</div>
          </>
        )}
      </div>
      <button className="btn sm ghost cin-flip" onClick={() => setBack((b) => !b)}>{back ? L('Front side', 'الوجه الأمامي') : L('Back side', 'الوجه الخلفي')}</button>
    </div>
  );
}

// ---- motor insurance certificate
export function InsuranceCard({ p, expires }) {
  const I = p.ins, [co, coAr, color] = insurerInfo(I.company);
  return (
    <div className="cert ins" style={{ '--brand': color }}>
      <header><b>{co}</b><span className="ar">{coAr}</span></header>
      <h5><span className="ar">شهادة تأمين السيارات</span>{!isAr() && <i>Motor insurance certificate</i>}</h5>
      <div className="cert-grid">
        <Row ar="رقم العقد" en="Policy number" value={I.policy} />
        <Row ar="المؤمَّن له" en="Policy holder" value={`${p.person.first[1]} ${p.person.surname[1]} · ${I.owner}`} wide />
        <Row ar="رقم بطاقة التعريف" en="Owner ID number" value={I.ownerCin} />
        <Row ar="رقم التسجيل" en="Registration" value={<span className="plate-inline">{I.reg}</span>} />
        <Row ar="الصنع" en="Make" value={I.make} />
        <Row ar="الطراز" en="Model" value={I.model} />
        <Row ar="رقم الهيكل" en="Chassis number" value={<code>{I.chassis}</code>} wide />
        <Row ar="من" en="Cover starts" value={dayToDate(I.startDay)} />
        <Row ar="إلى" en="Cover ends" value={dayToDate(expires)} />
        <Row ar="تاريخ الإصدار" en="Issued" value={dayToDate(I.issueDay)} />
      </div>
      <ul className="cov">{COVERAGES.map((c) => <li key={c} className={I.coverage.includes(c) ? 'on' : ''}><i>{I.coverage.includes(c) && <Icon as={Check} size={11} />}</i>{L(COVERAGE_TEXT[c][0], COVERAGE_TEXT[c][1])}</li>)}</ul>
      <div className="cert-foot"><Stamp top={co.toUpperCase()} bottom={L('INSURANCE', 'تأمين')} center="TN" color={color} /><span className="seal">#{I.seal}</span></div>
    </div>
  );
}

// ---- vehicle technical inspection certificate + windscreen sticker
export function VtCard({ p, expires }) {
  const V = p.vt, [centre, centreAr] = centreInfo(V.centre);
  const result = { approved: L('APPROVED', 'مقبولة'), rejected: L('REJECTED', 'مرفوضة'), repairs: L('REPAIRS REQUIRED', 'إصلاحات مطلوبة') }[V.result];
  return (
    <div className="cert vt">
      <div className="vt-sticker" dir="rtl">
        <small>عدد: {V.no}</small>
        <b>شهادة الفحص الفني</b>
        <span>صالحة الى غاية</span>
        <strong>{dayToDate(expires)}</strong>
        <em>{V.reg}</em>
      </div>
      <div className="vt-sheet">
        <h5><span className="ar">شهادة الفحص الفني للعربات</span>{!isAr() && <i>Vehicle technical inspection certificate</i>}</h5>
        <div className="cert-grid">
          <Row ar="رقم الشهادة" en="Certificate no." value={V.no} />
          <Row ar="رقم التسجيل" en="Registration" value={<span className="plate-inline">{V.reg}</span>} />
          <Row ar="الصنع · الطراز" en="Make · model" value={`${V.make} · ${V.model}`} wide />
          <Row ar="رقم الهيكل" en="Chassis number" value={<code>{V.chassis}</code>} wide />
          <Row ar="تاريخ الفحص" en="Inspection date" value={dayToDate(V.day)} />
          <Row ar="صالحة إلى" en="Expires" value={dayToDate(expires)} />
          <Row ar="رقم الفحص التسلسلي" en="Inspection sequence" value={`#${V.seq}`} />
          <Row ar="الصنف والاستعمال" en="Category & usage" value={V.category === 'utility' ? L('Utility vehicle · goods', 'سيارة نفعية · بضائع') : L('Private car · personal use', 'سيارة خاصّة · استعمال شخصي')} />
          <Row ar="النتيجة" en="Result" value={<b className={`res ${V.result}`}>{result}</b>} />
          <Row ar="مركز الفحص" en="Inspection centre" value={isAr() ? centreAr : centre} wide />
        </div>
        <div className="cert-foot"><div className="sig-box"><span className="ar">إمضاء المسؤول</span><Signature seed={V.no.length * 997 + V.seq} color="#222" /></div><Stamp top="ATTT · الوكالة الفنية للنقل البري" bottom={L('TECHNICAL INSPECTION', 'الفحص الفني')} center="ATTT" color="#1d4fa0" /><span className="seal">#{V.seal}</span></div>
      </div>
    </div>
  );
}
void BASE_DATE;
