// Road-control HUD: speed limit, signal ahead, wrong-way warning, toll payment and the police
// document inspection (national ID · insurance · technical inspection). English / Arabic.
import { useEffect, useRef, useState } from 'react';
import { CinCard, InsuranceCard, VtCard } from './PaperCards.jsx';
import { resolveCost } from '../game/papers.js';
import gsap from 'gsap';
import { useTraffic, DOCS, dayToDate, gameDay, payToll, renewDoc, payInspectionFines, finishInspection, routeControls } from '../game/trafficControl.js';
import { useGame } from '../store/useGame.js';
import { Icon } from './icons.jsx';
import { Ban, Siren, IdCard, ShieldCheck, ShieldAlert, FileCheck, Receipt, Coins, CircleCheck, CircleX, ScanLine, TriangleAlert, Route, RefreshCw, Shield } from 'lucide-react';
import { L, DT, M, SEC, KMH } from '../i18n/core.js';

const DOC_ICON = { cin: IdCard, insurance: ShieldCheck, vt: FileCheck };

function LimitSign() {
  const limit = useTraffic((s) => s.limit);
  const sig = useTraffic((s) => s.signalAhead);
  const rules = useGame((s) => s.settings.trafficRules);
  if (!rules) return null;
  return (
    <div className="tr-signs">
      <div className="tr-limit" title={L(`Speed limit ${limit} km/h`, `السرعة القصوى ${limit} كم/س`)}><b>{limit}</b></div>
      {sig && (
        <div className="tr-signal" title={L('Traffic light ahead', 'ضوء مرور أمامك')}>
          {['red', 'amber', 'green'].map((k) => <i key={k} className={`${k} ${sig.state === k ? 'on' : ''}`} />)}
          <small>{Math.round(sig.dist)} {M()}</small>
        </div>
      )}
    </div>
  );
}

function Banners() {
  const wrong = useTraffic((s) => s.wrongWay);
  const restriction = useTraffic((s) => s.restriction);
  const cp = useTraffic((s) => s.checkpoint);
  return (
    <div className="tr-banners">
      {wrong && (
        <div className="tr-banner wrong">
          <Icon as={Ban} size={26} />
          <div><b>{L('NO ENTRY · WRONG WAY', 'اتّجاه ممنوع')}</b><small>{L('You are driving against the traffic on the autoroute: turn around now', 'أنت تسير عكس حركة المرور على الطريق السيّارة: استدر فوراً')}</small></div>
        </div>
      )}
      {cp && (
        <div className="tr-banner police">
          <Icon as={Siren} size={24} />
          <div><b>{L('POLICE CHECKPOINT', 'مراقبة أمنية')}</b><small>{cp.stopNow ? L('Stop in the yellow box and wait for the officer', 'توقّف داخل المربّع الأصفر وانتظر العون') : L(`Slow down: checkpoint at the ${cp.name} entrance in ${Math.round(-cp.along)} m`, `خفّف السرعة: نقطة تفتيش عند مدخل ${cp.ar} بعد ${Math.round(-cp.along)} م`)}</small></div>
        </div>
      )}
      {restriction > 0 && (
        <div className="tr-banner restrict">
          <Icon as={TriangleAlert} size={22} />
          <div><b>{L('Licence restriction', 'تقييد رخصة السياقة')}</b><small>{L(`Speed limited to 50 km/h for ${Math.ceil(restriction)} s after repeated offences`, `السرعة محدودة بـ 50 كم/س لمدّة ${Math.ceil(restriction)} ث بعد مخالفات متكرّرة`)}</small></div>
        </div>
      )}
    </div>
  );
}

function TollCard() {
  const toll = useTraffic((s) => s.toll);
  const coins = useGame((s) => s.coins);
  useEffect(() => {
    if (!toll) return;
    const k = (e) => { if (e.code === 'KeyE' || e.code === 'Enter') payToll(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [!!toll]);
  if (!toll) return null;
  const cats = [L('Cat. 1 · car', 'الصنف 1 · سيارة'), L('Cat. 2 · shared taxi / van', 'الصنف 2 · لواج / شاحنة صغيرة'), L('Cat. 3 · truck', 'الصنف 3 · شاحنة')];
  return (
    <div className="tr-card toll">
      <header>
        <span className="tr-badge">{L('TOLL', 'محطة استخلاص')} · {toll.auto}</span>
        <b>{L(toll.name, toll.ar)}</b>
      </header>
      <table className="tr-prices">
        <tbody>
          {cats.map((l, i) => <tr key={i} className={i === 0 ? 'mine' : ''}><td>{l}</td><td>{toll.price[i]} {DT()}</td></tr>)}
        </tbody>
      </table>
      {toll.paid ? (
        <div className="tr-ok"><Icon as={CircleCheck} size={16} />{L('Paid · barrier open · have a good trip', 'تمّ الدفع · الحاجز مفتوح · طريق السلامة')}</div>
      ) : (
        <>
          <button className="btn primary" disabled={!toll.canPay} onClick={payToll}>
            <Icon as={Coins} size={16} />{toll.canPay ? L(`Pay ${toll.price[0]} DT`, `ادفع ${toll.price[0]} د.ت`) : L('Stop at the booth to pay', 'توقّف عند الكشك للدفع')}<kbd>E</kbd>
          </button>
          {coins < toll.price[0] && <small className="muted">{L('Not enough cash: the rest is added to your fine balance.', 'رصيدك غير كافٍ: يُضاف الباقي إلى رصيد الخطايا.')}</small>}
        </>
      )}
    </div>
  );
}

const STATUS_TEXT = () => ({
  valid: L('Valid', 'صالحة'), missing: L('Not presented', 'غير مقدَّمة'), expired: L('Expired', 'منتهية الصلاحية'),
  mismatch: L('Not authentic / does not match', 'غير مطابقة'), failed: L('Inspection not passed', 'لم تجتز الفحص'),
});
const FIX_TEXT = () => ({
  missing: L('Get a duplicate', 'استخراج نسخة'), expired: L('Renew on the spot', 'تجديد فوري'), mismatch: L('Re-issue for this vehicle', 'إعادة الإصدار لهذه السيارة'), failed: L('Re-inspect the vehicle', 'إعادة الفحص'),
});

function DocTile({ k, st, i, on, onSelect }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    const tl = gsap.timeline();
    tl.fromTo(el, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, delay: i * 0.3, ease: 'power3.out' })
      .fromTo(el.querySelector('.scan'), { top: '0%', opacity: 1 }, { top: '100%', duration: 0.7, ease: 'power1.inOut' })
      .to(el.querySelector('.scan'), { opacity: 0, duration: 0.2 })
      .fromTo(el.querySelector('.stamp'), { scale: 2.2, opacity: 0, rotate: -24 }, { scale: 1, opacity: 1, rotate: -8, duration: 0.3, ease: 'back.out(2)' });
    return () => tl.kill();
  }, []);
  const ok = st.status === 'valid';
  const cost = resolveCost(k, st.status);
  return (
    <div className={`doc ${ok ? 'valid' : 'bad'} ${on ? 'sel' : ''}`} ref={ref} onClick={onSelect} role="button" tabIndex={0}>
      <span className="scan" />
      <div className="doc-top"><Icon as={DOC_ICON[k]} size={22} /><div><b>{DOCS[k].name}</b></div></div>
      <div className="doc-row"><span>{L('Status', 'الحالة')}</span><b>{STATUS_TEXT()[st.status]}</b></div>
      <div className="doc-row"><span>{L('Expires', 'تاريخ الانتهاء')}</span><b>{dayToDate(st.expires)}</b></div>
      {st.reasons.map((r, j) => <div key={j} className="doc-why"><Icon as={CircleX} size={12} />{r}</div>)}
      {!ok && <div className="doc-row fine"><span>{L('Fine', 'الخطيّة')}</span><b>{st.fine} {DT()}</b></div>}
      {!ok && <button className="btn sm" onClick={(e) => { e.stopPropagation(); renewDoc(k); }}><Icon as={RefreshCw} size={14} />{FIX_TEXT()[st.status]}{cost ? ` · ${cost} ${DT()}` : ''}</button>}
      <span className="stamp">{ok ? <><Icon as={CircleCheck} size={14} />{L('VALID', 'مطابقة')}</> : <><Icon as={CircleX} size={14} />{L('NOT VALID', 'غير مطابقة')}</>}</span>
    </div>
  );
}

function Inspection() {
  const insp = useTraffic((s) => s.inspection);
  const coins = useGame((s) => s.coins);
  const papers = useGame((s) => s.papers);
  const docs = useGame((s) => s.documents);
  const [sel, setSel] = useState('cin');
  if (!insp || !papers) return null;
  const st = insp.status;
  const keys = Object.keys(DOCS);
  const bad = keys.filter((k) => !st[k].valid);
  const total = insp.fines.reduce((a, f) => a + f.amount, 0);
  const shown = papers.carried[sel];
  return (
    <div className="tr-modal">
      <div className="tr-sheet wide">
        <header>
          <span className="tr-ic"><Icon as={Shield} size={26} /></span>
          <div><small>{L('NATIONAL GUARD · ROAD CHECK', 'الحرس الوطني · مراقبة الطرقات')}</small><b>{L('Your papers, please', 'الوثائق من فضلك')}</b></div>
        </header>
        <p className="muted"><Icon as={ScanLine} size={14} /> {L(`The officer checks that each document is presented, authentic (seal, owner, registration and chassis all match) and valid. Today: ${dayToDate(gameDay())}`, `يتثبّت العون من تقديم كلّ وثيقة ومن صحّتها (الختم والمالك ورقم التسجيل ورقم الهيكل) ومن صلاحيتها. اليوم: ${dayToDate(gameDay())}`)}</p>
        <div className="insp-grid">
          <div className="docs">{keys.map((k, i) => <DocTile key={k} k={k} i={i} st={st[k]} on={sel === k} onSelect={() => setSel(k)} />)}</div>
          <div className="doc-view">
            {!shown ? <div className="doc-missing"><Icon as={CircleX} size={28} />{L('This document was not presented.', 'لم تُقدَّم هذه الوثيقة.')}</div>
              : sel === 'cin' ? <CinCard p={papers} expires={docs.cin} /> : sel === 'insurance' ? <InsuranceCard p={papers} expires={docs.insurance} /> : <VtCard p={papers} expires={docs.vt} />}
          </div>
        </div>
        {total > 0 && (
          <div className={`tr-fines ${insp.finesPaid ? 'paid' : ''}`}>
            <Icon as={Receipt} size={18} />
            <div><b>{L(`Penalty notice · ${total} DT`, `محضر مخالفة · ${total} د.ت`)}</b><small>{insp.fines.map((f) => `${DOCS[f.doc].name} (${STATUS_TEXT()[f.status] || ''})`).join(' · ')}</small></div>
            {insp.finesPaid ? <span className="tr-ok"><Icon as={CircleCheck} size={14} />{L('Paid', 'مدفوعة')}</span> : <button className="btn sm danger" onClick={payInspectionFines}>{L('Pay fines', 'ادفع الخطايا')}{coins < total ? L(' (debt)', ' (دَين)') : ''}</button>}
          </div>
        )}
        <div className="btn-row">
          <button className="btn primary lg" disabled={!insp.cleared} onClick={finishInspection}>
            <Icon as={insp.cleared ? ShieldCheck : ShieldAlert} size={18} />
            {insp.cleared ? L('Continue · have a good trip', 'واصل · طريق السلامة') : bad.length ? L(`Resolve ${bad.length} document${bad.length > 1 ? 's' : ''} to continue`, `عالج ${bad.length === 1 ? 'وثيقة واحدة' : `${bad.length} وثائق`} للمواصلة`) : L('Pay the fines to continue', 'ادفع الخطايا للمواصلة')}
          </button>
        </div>
      </div>
    </div>
  );
}

function RouteInfo() {
  const gps = useGame((s) => s.gps);
  const active = useGame((s) => s.active);
  if (!gps?.route || active) return null;
  const rc = routeControls(gps.route);
  if (!rc || (!rc.tolls.length && !rc.checkpoints)) return null;
  return (
    <div className="tr-route">
      <Icon as={Route} size={14} />
      {rc.tolls.length > 0 && <span>{L(`${rc.tolls.length} toll${rc.tolls.length > 1 ? 's' : ''}`, `${rc.tolls.length} محطة استخلاص`)} · {rc.total} {DT()}</span>}
      {rc.checkpoints > 0 && <span>{L(`${rc.checkpoints} checkpoint${rc.checkpoints > 1 ? 's' : ''}`, `${rc.checkpoints} نقطة تفتيش`)}</span>}
    </div>
  );
}
void SEC; void KMH;

export default function TrafficHUD() {
  return (
    <>
      <LimitSign />
      <Banners />
      <TollCard />
      <RouteInfo />
      <Inspection />
    </>
  );
}
