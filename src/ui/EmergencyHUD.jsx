import { useEffect, useRef } from 'react';
import { useEm, em, SEVERITY, UNIT_INFO, STATE_LABEL, unitEta, declineAssistance, payRepair } from '../game/emergency.js';
import { useGame } from '../store/useGame.js';
import { Icon, UNIT_ICONS } from './icons.jsx';
import { MapPin, ChevronRight, ChevronLeft, Car, Eye, FastForward, Play, Wrench, Siren, CircleCheck } from 'lucide-react';
import { L, isAr, DT } from '../i18n/core.js';
import { GOV_BY_ID } from '../data/governorates.js';

const PHASES = () => ({
  police: { cones: L('Placing cones', 'وضع المخاريط'), secure: L('Securing scene · directing traffic', 'تأمين المكان · تنظيم المرور'), pickup: L('Collecting cones', 'جمع المخاريط') },
  ambulance: { out: L('Running to the patient', 'التوجّه إلى المصاب'), treat: L('Providing first aid', 'تقديم الإسعافات الأوّلية'), stretcher: L('Bringing the stretcher', 'إحضار النقّالة'), carry: L('Carrying to the ambulance', 'النقل إلى سيارة الإسعاف'), load: L('Loading the patient', 'إركاب المصاب'), back: L('Returning to the cab', 'العودة إلى المقصورة'), leave: L('Transporting to hospital', 'النقل إلى المستشفى') },
  tow: { tilt: L('Lowering the flatbed', 'إنزال المنصّة'), winch: L('Winching the car aboard', 'سحب السيارة إلى المنصّة'), level: L('Raising the flatbed', 'رفع المنصّة'), strap: L('Strapping the car down', 'تثبيت السيارة'), tow: L('Towing to the garage', 'الجرّ إلى المرآب') },
  service: { walk: L('Walking to your car', 'التوجّه إلى سيارتك'), fix: L('Repairing on the spot', 'الإصلاح في عين المكان'), back: L('Packing up', 'جمع المعدّات') },
});

function UnitRow({ u }) {
  const eta = useRef();
  useEffect(() => {
    let id;
    const loop = () => {
      const s = unitEta(u.id);
      if (eta.current) eta.current.textContent = s != null ? L(`ETA ${Math.max(1, Math.round(s))} s`, `الوصول بعد ${Math.max(1, Math.round(s))} ث`) : '';
      id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [u.id]);
  const info = UNIT_INFO[u.type];
  const label = u.state === 'working' ? (PHASES()[u.type]?.[u.phase] || L('On scene', 'في المكان')) : u.state === 'unload' ? L('Unloading at the garage', 'الإنزال في المرآب') : STATE_LABEL[u.state] || u.state;
  return (
    <li className={`em-unit ${u.state}`}>
      <span className="em-ic"><Icon as={UNIT_ICONS[u.type]} size={18} /></span>
      <div><b>{info.name}</b>{!isAr() && <small>{info.ar}</small>}</div>
      <span className="em-st">{label}<i ref={eta} /></span>
    </li>
  );
}

export default function EmergencyHUD() {
  const list = useEm((s) => s.list);
  const follow = useEm((s) => s.follow);
  const timeScale = useEm((s) => s.timeScale);
  if (!list.length) return null;
  const shown = list.slice(-2);
  return (
    <div className="em-wrap">
      {shown.map((inc) => {
        const sev = SEVERITY[inc.severity];
        return (
          <section key={inc.id} className={`em-card ${inc.status}`} style={{ '--sev': sev.color }}>
            <header>
              <span className="em-badge"><Icon as={inc.status === 'cleared' ? CircleCheck : Siren} size={12} />{sev.name}</span>
              <span className="em-title">{inc.status === 'cleared' ? L('Road clear', 'الطريق سالكة') : inc.kind === 'ped' ? L('Accident with injured pedestrian', 'حادث مع مترجّل مصاب') : inc.player ? L('Your vehicle · accident', 'سيارتك · حادث') : L('Traffic accident', 'حادث مرور')}</span>
            </header>
            <div className="em-loc"><Icon as={MapPin} size={13} />{inc.inc.place} · {inc.inc.gov}</div>
            <ul className="em-units">{inc.units.map((u) => <UnitRow key={u.id} u={u} />)}</ul>
            {inc.log[0] && <div className="em-log"><Icon as={isAr() ? ChevronLeft : ChevronRight} size={14} className="gold" />{L(inc.log[0].en, inc.log[0].ar)}</div>}
            {inc.status !== 'cleared' && (
              <div className="em-actions">
                <button onClick={() => useEm.setState({ follow: !follow })}>{follow ? <><Icon as={Car} size={14} />{L('Car view', 'منظر السيارة')}</> : <><Icon as={Eye} size={14} />{L('Scene view', 'منظر الحادث')}</>}</button>
                <button onClick={() => useEm.setState({ timeScale: timeScale === 1 ? 3 : 1 })}>{timeScale === 1 ? <><Icon as={FastForward} size={14} />{L('Speed ×3', 'سرعة ×3')}</> : <><Icon as={Play} size={14} />{L('Normal speed', 'سرعة عادية')}</>}</button>
                {inc.player && inc.severity === 'minor' && inc.roadside && <button onClick={() => declineAssistance(inc.id)}>{L('Decline · continue', 'رفض · مواصلة')}</button>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function GarageModal() {
  const g = useEm((s) => s.garage);
  const coins = useGame((s) => s.coins);
  if (!g) return null;
  const rows = [[L('Bodywork & paint', 'الهيكل والطلاء'), g.costs.bodywork], [L('Headlights', 'الأضواء الأمامية'), g.costs.lights], [L('Mechanical repair', 'الإصلاح الميكانيكي'), g.costs.mechanics], [L('Towing', 'الجرّ'), g.costs.towing]];
  const short = Math.max(0, g.total - coins);
  return (
    <div className="modal">
      <div className="res-card garage-card">
        <div className="kicker">{L('Car workshop', 'ورشة ميكانيك السيارات')}{g.gov && GOV_BY_ID[g.gov] ? ` · ${GOV_BY_ID[g.gov].name}` : ''}</div>
        <h2>{L('Repair your car', 'أصلح سيارتك')}</h2>
        <p className="muted">{L(`The recovery truck delivered your car to the workshop. Damage assessed at ${Math.round(g.damage * 100)}%.`, `سلّمت شاحنة الجرّ سيارتك إلى الورشة. قُدّرت الأضرار بـ ${Math.round(g.damage * 100)}%.`)}</p>
        <div className="dmg-bar"><i style={{ width: `${g.damage * 100}%` }} /></div>
        <table className="bill">
          <tbody>
            {rows.filter(([, v]) => v > 0).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v} {DT()}</td></tr>)}
            <tr className="tot"><td>{L('Total', 'المجموع')}</td><td>{g.total} {DT()}</td></tr>
          </tbody>
        </table>
        <p className="muted">{L('Your balance', 'رصيدك')}: <b className="gold">{coins} {DT()}</b>{short > 0 && <> · {L(`insurance covers the remaining ${short} DT`, `يغطّي التأمين الباقي ${short} د.ت`)}</>}</p>
        <div className="btn-row center">
          <button className="btn primary lg" onClick={payRepair}><Icon as={Wrench} size={18} />{L('Pay & repair · resume driving', 'ادفع وأصلح · واصل القيادة')}</button>
        </div>
      </div>
    </div>
  );
}

// keep em in the module graph for hot reload friendliness
export const _em = em;
