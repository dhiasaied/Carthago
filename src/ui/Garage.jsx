import { useState } from 'react';
import Panel from './Panel.jsx';
import { CinCard, InsuranceCard, VtCard } from './PaperCards.jsx';
import { ensurePapers, checkPapers, setCarried, resolveCost, fullName, DOC_KEYS } from '../game/papers.js';
import { MODELS, PLAYER_MODELS } from '../three/fleet.js';
import { useGame } from '../store/useGame.js';
import { PAINTS, RIMS } from '../data/rewards.js';
import { MODES } from '../three/Car.jsx';
import { Icon } from './icons.jsx';
import { Lock, IdCard, ShieldCheck, FileCheck, RefreshCw, Receipt, BadgeCheck, Eye } from 'lucide-react';
import { DOCS, dayToDate, renewDoc } from '../game/trafficControl.js';
import { L, DT, KMH, KM } from '../i18n/core.js';
import { violationLabel } from '../i18n/traffic.js';

const DOC_ICON = { cin: IdCard, insurance: ShieldCheck, vt: FileCheck };
const ST = () => ({ valid: L('Valid', 'صالحة'), missing: L('Left at home', 'متروكة في المنزل'), expired: L('Expired', 'منتهية'), mismatch: L('Belongs to another vehicle', 'تخصّ سيارة أخرى'), failed: L('Inspection not passed', 'لم تجتز الفحص') });
function Papers() {
  useGame((s) => s.documents); useGame((s) => s.km); useGame((s) => s.car?.model);
  const papers = useGame((s) => s.papers);
  const pts = useGame((s) => s.licencePoints);
  const debt = useGame((s) => s.fineDebt);
  const viol = useGame((s) => s.violations) || [];
  const payDebt = useGame((s) => s.payDebt);
  const docs = useGame((s) => s.documents);
  const [view, setView] = useState(null);
  const p = papers || ensurePapers();
  const st = checkPapers();
  return (
    <>
      <h4>{L('Driver & vehicle papers', 'وثائق السائق والسيارة')}</h4>
      <p className="muted">{L(`${fullName(p, 'en')} · ID ${p.person.cin} · plate`, `${fullName(p, 'ar')} · بطاقة عدد ${p.person.cin} · لوحة`)} <span className="plate-inline">{`${p.plate.num} تونس ${p.plate.series}`}</span></p>
      <div className="papers">
        {DOC_KEYS.map((k) => (
          <div key={k} className={`paper ${st[k].status === 'valid' ? '' : 'bad'}`}>
            <Icon as={DOC_ICON[k]} size={18} />
            <div><b>{DOCS[k].name}</b><small>{ST()[st[k].status]} · {L(`until ${dayToDate(st[k].expires)}`, `إلى ${dayToDate(st[k].expires)}`)}</small>
              <label className="toggle mini"><input type="checkbox" checked={!!p.carried[k]} onChange={(e) => setCarried(k, e.target.checked)} /><span />{L('Carried in the glovebox', 'في درج السيارة')}</label></div>
            <div className="paper-act">
              <button className="btn sm ghost" onClick={() => setView(k)}><Icon as={Eye} size={13} />{L('View', 'عرض')}</button>
              {st[k].status !== 'valid' && st[k].status !== 'missing' && <button className="btn sm" onClick={() => renewDoc(k)}><Icon as={RefreshCw} size={13} />{resolveCost(k, st[k].status)} {DT()}</button>}
            </div>
          </div>
        ))}
        <div className="paper">
          <Icon as={BadgeCheck} size={18} />
          <div><b>{L(`Driving licence · ${pts}/12 points`, `رخصة السياقة · ${pts}/12 نقطة`)}</b><small>{L('Points come back slowly with clean driving', 'تعود النقاط تدريجياً مع القيادة السليمة')}</small></div>
          <span />
        </div>
        {debt > 0 && (
          <div className="paper bad">
            <Icon as={Receipt} size={18} />
            <div><b>{L(`Unpaid fines · ${debt} DT`, `خطايا غير مدفوعة · ${debt} د.ت`)}</b><small>{L('Repaid automatically from mission earnings', 'تُسدَّد تلقائياً من أرباح المهام')}</small></div>
            <button className="btn sm danger" onClick={payDebt}>{L('Pay now', 'ادفع الآن')}</button>
          </div>
        )}
      </div>
      {view && (
        <div className="paper-view" onClick={() => setView(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            {view === 'cin' ? <CinCard p={p} expires={docs.cin} /> : view === 'insurance' ? <InsuranceCard p={p} expires={docs.insurance} /> : <VtCard p={p} expires={docs.vt} />}
            <button className="btn sm" onClick={() => setView(null)}>{L('Close', 'إغلاق')}</button>
          </div>
        </div>
      )}
      {viol.length > 0 && (
        <ul className="viol-list">
          {viol.slice(0, 8).map((v, i) => <li key={i}><span>{violationLabel(v.type)}{v.warning ? L(' · warning', ' · تنبيه') : ''}</span><b>{v.fine ? `${v.fine} ${DT()}` : v.paidAtCheckpoint ? `${v.paidAtCheckpoint} ${DT()}` : '-'}{v.points ? ` · -${v.points} ${L('pts', 'نقاط')}` : ''}</b></li>)}
        </ul>
      )}
    </>
  );
}

// choose what you drive: the CARTHAGO GT, the Tunisian-built Wallyscar range or an everyday car
function VehiclePicker() {
  const car = useGame((s) => s.car);
  const setCar = useGame((s) => s.setCar);
  return (
    <>
      <h4>{L('Your vehicle', 'سيارتك')}</h4>
      <div className="veh-grid">
        {PLAYER_MODELS.map((k) => {
          const M = k === 'gt' ? null : MODELS[k];
          const nm = M ? L(M.name[0], M.name[1]) : 'CARTHAGO GT';
          const top = Math.round((M ? M.phys.max : 1) * 84 * 3.6);
          return (
            <button key={k} className={`veh ${car.model === k || (!car.model && k === 'gt') ? 'on' : ''}`} onClick={() => setCar('model', k)}>
              <b>{nm}</b><small>{k.startsWith('wallys') ? L('Made in Tunisia', 'صُنعت في تونس') : M ? ({ sedan: L('Family saloon', 'سيارة عائلية'), suv: L('Crossover SUV', 'سيارة رياضية متعدّدة الاستعمال'), offroad: L('Off-road 4x4', 'رباعية الدفع'), pickup: L('Workhorse pickup', 'شاحنة خفيفة') }[k] || M.kind) : L('Sports GT', 'رياضية')}</small>
              <em>{top} {KMH()}</em>
            </button>
          );
        })}
      </div>
      <p className="muted">{L('Changing vehicle means your insurance and technical inspection must be re-issued for it (the police check the chassis number).', 'تغيير السيارة يتطلّب إعادة إصدار التأمين والفحص الفنّي لها (الشرطة تتثبّت من رقم الهيكل).')}</p>
    </>
  );
}

export default function Garage() {
  const car = useGame((s) => s.car);
  const setCar = useGame((s) => s.setCar);
  const done = useGame((s) => Object.keys(s.progress).length);
  const mode = useGame((s) => s.speedMode);
  const setSpeedMode = useGame((s) => s.setSpeedMode);
  const top = useGame((s) => s.topSpeed);
  const km = useGame((s) => s.km);
  return (
    <Panel title={L('Garage', 'المرآب')} kicker={L('CARTHAGO GT · Tunisian edition', 'قرطاج GT · النسخة التونسية')} side className="garage">
      <div className="stagger">
        <VehiclePicker />
        <h4>{L('Paint', 'الطلاء')}</h4>
        <div className="swatches">
          {PAINTS.map((p) => {
            const locked = done < p.unlock;
            return (
              <button key={p.id} disabled={locked} className={`sw ${car.paint === p.id ? 'on' : ''}`} onClick={() => setCar('paint', p.id)} title={locked ? L(`Unlocks after ${p.unlock} missions`, `يُفتح بعد ${p.unlock} مهمّة`) : p.name}>
                <span className="dot" style={{ background: `radial-gradient(circle at 30% 30%, #fff8, ${p.color} 45%, #000a)` }} />
                <span className="nm">{p.name}</span>
                {locked && <span className="lock"><Icon as={Lock} size={11} />{p.unlock}</span>}
              </button>
            );
          })}
        </div>
        <h4>{L('Wheels', 'العجلات')}</h4>
        <div className="swatches small">
          {RIMS.map((r) => {
            const locked = done < r.unlock;
            return (
              <button key={r.id} disabled={locked} className={`sw ${car.rim === r.id ? 'on' : ''}`} onClick={() => setCar('rim', r.id)}>
                <span className="dot" style={{ background: r.color }} /><span className="nm">{r.name}</span>
                {locked && <span className="lock"><Icon as={Lock} size={11} />{r.unlock}</span>}
              </button>
            );
          })}
        </div>
        <h4>{L('Tunisian livery', 'الطلاء التونسي')}</h4>
        <label className="toggle"><input type="checkbox" checked={car.livery} onChange={(e) => setCar('livery', e.target.checked)} /><span />{L('Flag emblem on hood, roof and doors', 'شعار العلم على الغطاء والسقف والأبواب')}</label>
        <label className="toggle"><input type="checkbox" checked={car.flag} onChange={(e) => setCar('flag', e.target.checked)} /><span />{L('Waving flag on the rear mast', 'علم يرفرف على السارية الخلفية')}</label>
        <h4>{L('Drive mode', 'وضع القيادة')}</h4>
        <div className="seg">
          {Object.entries(MODES).map(([id, m]) => (
            <button key={id} className={mode === id ? 'on' : ''} onClick={() => setSpeedMode(id)}>{m.label}<small>{Math.round(m.max * 3.6)} {KMH()}</small></button>
          ))}
        </div>
        <Papers />
        <div className="specs">
          <div><small>{L('Engine', 'المحرّك')}</small><b>{L('4.0 V8 twin-turbo', '4.0 V8 توربو مزدوج')}</b></div>
          <div><small>{L('Power', 'القوّة')}</small><b>{L('720 hp', '720 حصاناً')}</b></div>
          <div><small>{L('Your top speed', 'أقصى سرعة بلغتها')}</small><b>{top} {KMH()}</b></div>
          <div><small>{L('Distance driven', 'المسافة المقطوعة')}</small><b>{km.toFixed(1)} {KM()}</b></div>
        </div>
      </div>
    </Panel>
  );
}
