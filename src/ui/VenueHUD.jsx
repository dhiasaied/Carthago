// On-foot HUD and venue screens: interaction prompt, get in / out, ride progress, supermarket aisles,
// checkout and receipt, souk merchants (with bargaining), station cafe, ticket office (guichet) and taxi.
import { useState, useEffect } from 'react';
import { useFoot, toggleFoot, interact } from '../game/onfoot.js';
import { useRide, setFastForward, startRide } from '../game/rides.js';
import { useVenue, closeModal, addToBasket, removeFromBasket, basketTotal, checkout, buyDirect, bargain, louageDestinations, busDestinations, taxiDestinations, destName, buyTicket, findTicket, venueName, VENUE_BY_ID, fare, payFare } from '../game/venueState.js';
import { AISLES, SOUK_TRADES, SNACKS, fmtDT } from '../data/products.js';
import { BRANDS } from '../data/venues.js';
import { BUS_STOPS, BUS_ROUTES } from '../data/trafficNet.js';
import { ROAD_NODES } from '../data/roads.js';
import { stopName } from '../three/RoadSignage.jsx';
import { useGame } from '../store/useGame.js';
import { L, DT, isAr, fmtDate } from '../i18n/core.js';
import { Icon } from './icons.jsx';
import { Fuel, SprayCan, Gauge, Wrench, Banknote, Scissors, Footprints, Car, ShoppingCart, Ticket, Store, Coffee, CreditCard, Receipt, X, Plus, Minus, FastForward, Play, Bus, Handshake, MapPin, Hand } from 'lucide-react';
import { care, engineOf, FUELS, FUEL_KEYS } from '../game/carcare.js';
import { useFuel, setGrade, setTarget, startPump, stopPump, payPump, closePump, compatible, fullCost, AMOUNTS, SERVICES, startService, jobView } from '../game/fuelstation.js';
import { FUEL_BRANDS } from '../data/venues.js';

const ICON = { cart: ShoppingCart, pay: CreditCard, shop: Store, cafe: Coffee, ticket: Ticket, board: Bus, car: Car, barber: Scissors, fuel: Fuel, wash: SprayCan, air: Gauge, oil: Wrench };
const name2 = (en, ar) => L(en, ar);

function Prompt() {
  const active = useFoot((s) => s.active);
  const prompt = useFoot((s) => s.prompt);
  const nearCar = useFoot((s) => s.nearCar);
  const canExit = useFoot((s) => s.canExit);
  const ride = useRide((s) => s.ride);
  const modal = useVenue((s) => s.modal);
  if (ride || modal) return null;
  return (
    <div className="foot-hud">
      {active && prompt && (
        <button className="foot-prompt" onClick={interact}><kbd>E</kbd><Icon as={ICON[prompt.icon] || Hand} size={17} />{prompt.label}</button>
      )}
      {active ? (nearCar && <button className="foot-btn" onClick={toggleFoot}><kbd>F</kbd><Icon as={Car} size={16} />{L('Get in the car', 'اركب السيارة')}</button>)
        : canExit && <button className="foot-btn ghost" onClick={toggleFoot}><kbd>F</kbd><Icon as={Footprints} size={16} />{L('Get out and walk', 'انزل وامشِ')}</button>}
    </div>
  );
}

function RideCard() {
  const r = useRide((s) => s.ride);
  const [ff, setFf] = useState(false);
  if (!r) return null;
  const what = { taxi: L('Taxi', 'تاكسي'), collectif: L('Shared taxi', 'تاكسي جماعي'), bus: L('Bus', 'حافلة'), louage: L('Louage', 'لواج') }[r.mode];
  return (
    <div className="ride-card">
      <div className="kicker"><Icon as={r.mode === 'bus' ? Bus : Car} size={13} />{what} · {L('passenger', 'راكب')}</div>
      <b><Icon as={MapPin} size={15} />{r.toName}</b>
      <div className="bar"><i style={{ width: `${Math.round(r.progress * 100)}%` }} /></div>
      <div className="ride-row"><span>{Math.round(r.progress * 100)}%</span><span>{r.fare ? `${r.fare} ${DT()}` : ''}</span>
        <button className="btn sm" onClick={() => { setFastForward(!ff); setFf(!ff); }}><Icon as={ff ? Play : FastForward} size={14} />{ff ? L('Normal', 'عادي') : L('Fast-forward', 'تسريع')}</button></div>
    </div>
  );
}

const Price = ({ v }) => <b className="price">{fmtDT(v)} <small>{DT()}</small></b>;
// packaging drawn from the product's pack shape, colour and brand (no logos: a plain coloured band)
function Pack({ row }) {
  const [, , , , color, , pack = 'box', brand, accent] = row;
  const a = accent || 'rgba(0,0,0,.25)';
  const shape = {
    carton: <><path d="M10 14 L20 6 L30 14 V44 H10 Z" fill={color} stroke="#0003" /><path d="M10 14 H30" stroke="#0002" /><rect x="10" y="24" width="20" height="9" fill={a} /></>,
    bottle: <><rect x="16" y="3" width="8" height="7" rx="1.5" fill={a} /><path d="M14 12 Q14 9 17 9 H23 Q26 9 26 12 L28 18 V44 H12 V18 Z" fill={color} stroke="#0003" /><rect x="12" y="26" width="16" height="9" fill={a} opacity=".85" /></>,
    can: <><rect x="11" y="12" width="18" height="32" rx="3" fill={color} stroke="#0003" /><rect x="11" y="22" width="18" height="10" fill={a} /><ellipse cx="20" cy="12" rx="9" ry="2.5" fill="#cfd3d8" /></>,
    tube: <><path d="M12 8 H28 L25 40 H15 Z" fill={color} stroke="#0003" /><rect x="17" y="40" width="6" height="5" fill="#eee" /><rect x="13" y="16" width="14" height="8" fill={a} /></>,
    jar: <><rect x="13" y="8" width="14" height="6" rx="1" fill={a} /><rect x="11" y="14" width="18" height="30" rx="4" fill={color} stroke="#0003" /><rect x="11" y="24" width="18" height="9" fill="#fff8" /></>,
    bag: <><path d="M9 10 H31 L33 44 H7 Z" fill={color} stroke="#0003" /><path d="M9 10 L12 6 H28 L31 10" fill={color} stroke="#0003" /><rect x="10" y="22" width="20" height="10" fill={a} opacity=".8" /></>,
    box: <><rect x="7" y="12" width="26" height="32" rx="2" fill={color} stroke="#0003" /><rect x="7" y="12" width="26" height="7" fill={a} /></>,
    tray: <><rect x="5" y="24" width="30" height="16" rx="3" fill={color} stroke="#0003" /><rect x="5" y="20" width="30" height="5" rx="2" fill="#ffffffaa" /><rect x="9" y="30" width="22" height="5" fill={a} opacity=".7" /></>,
    loaf: <><ellipse cx="20" cy="30" rx="16" ry="10" fill={color} stroke="#0003" /><path d="M10 27 L14 33 M17 25 L21 32 M24 25 L28 31" stroke="#0002" strokeWidth="2" /></>,
    pack: <><rect x="6" y="14" width="28" height="28" rx="3" fill={color} stroke="#0003" /><rect x="6" y="25" width="28" height="8" fill={a} /></>,
  }[pack] || null;
  return (
    <span className="pack-svg" title={brand || ''}>
      <svg viewBox="0 0 40 48" width="40" height="48" aria-hidden="true">{shape}</svg>
      {brand && <i style={{ background: accent || '#333' }}>{brand}</i>}
    </span>
  );
}
function Sheet({ title, kicker, icon, children, wide }) {
  return (
    <div className="v-modal" onClick={closeModal}>
      <div className={`v-sheet ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <header><span className="v-ic"><Icon as={icon} size={22} /></span><div><small>{kicker}</small><b>{title}</b></div><button className="x" onClick={closeModal} aria-label={L('Close', 'إغلاق')}><Icon as={X} size={17} /></button></header>
        {children}
      </div>
    </div>
  );
}
const itemOf = (row, extra = {}) => ({ id: row[0], en: row[1], ar: row[2], price: row[3], color: row[4], fx: row[5], ...extra });

function Aisle({ v, aisle }) {
  const A = AISLES[aisle];
  const basket = useVenue((s) => s.basket);
  const br = BRANDS[v.brand];
  return (
    <Sheet title={L(A.en, A.ar)} kicker={venueName(v)} icon={ShoppingCart} wide>
      <div className="prod-grid">
        {A.items.map((row) => {
          const it = itemOf(row), q = basket.find((b) => b.id === it.id)?.qty || 0;
          return (
            <div key={it.id} className="prod">
              <Pack row={row} />
              <div><b>{L(it.en, it.ar)}</b><Price v={it.price} /></div>
              <div className="qty">{q > 0 && <button onClick={() => removeFromBasket(it.id)} aria-label="-"><Icon as={Minus} size={14} /></button>}{q > 0 && <span>{q}</span>}<button onClick={() => addToBasket(it)} aria-label="+"><Icon as={Plus} size={14} /></button></div>
            </div>
          );
        })}
      </div>
      <div className="basket-bar" style={{ '--brand': br?.bg }}><Icon as={ShoppingCart} size={16} />{L(`${basket.reduce((a, b) => a + b.qty, 0)} items in your basket`, `${basket.reduce((a, b) => a + b.qty, 0)} منتج في سلّتك`)} · <Price v={basketTotal()} /><small>{L('Pay at a checkout near the entrance', 'ادفع في صندوق قرب المدخل')}</small></div>
    </Sheet>
  );
}
function Checkout({ v }) {
  const basket = useVenue((s) => s.basket);
  const coins = useGame((s) => s.coins);
  const total = basketTotal();
  return (
    <Sheet title={L('Checkout', 'صندوق الدفع')} kicker={venueName(v)} icon={CreditCard}>
      {!basket.length ? <p className="muted">{L('Your basket is empty. Browse the aisles first.', 'سلّتك فارغة. تصفّح الأروقة أوّلاً.')}</p> : (
        <>
          <ul className="bill-list">{basket.map((b) => <li key={b.id}><span>{b.qty} × {L(b.en, b.ar)}</span><b>{fmtDT(Math.round(b.qty * b.price * 1000) / 1000)} {DT()}</b></li>)}</ul>
          <div className="bill-total"><span>{L('Total', 'المجموع')}</span><Price v={total} /></div>
          <p className="muted">{L('Your balance', 'رصيدك')}: {fmtDT(coins)} {DT()}</p>
          <div className="btn-row"><button className="btn primary lg" disabled={coins < total} onClick={() => checkout(v)}><Icon as={CreditCard} size={18} />{coins < total ? L('Not enough dinars', 'لا يكفي رصيدك') : L(`Pay ${fmtDT(total)} DT`, `ادفع ${fmtDT(total)} د.ت`)}</button></div>
        </>
      )}
    </Sheet>
  );
}
// ---- barber: haircut and beard services; the result shows on your character
const CUTS = [
  { id: 'quiff', kind: 'hair', price: 12, en: 'Curly quiff', ar: 'تسريحة مرفوعة مجعّدة', d: ['Volume on top, short sides', 'حجم في الأعلى وجوانب قصيرة'] },
  { id: 'classic', kind: 'hair', price: 10, en: 'Classic cut', ar: 'حلاقة كلاسيكية', d: ['Scissors, side parting', 'بالمقص مع فرق جانبي'] },
  { id: 'fade', kind: 'hair', price: 15, en: 'Skin fade', ar: 'تدريج (ديقرادي)', d: ['Clipper fade, longer on top', 'تدريج بالماكينة وطول في الأعلى'] },
  { id: 'buzz', kind: 'hair', price: 8, en: 'Buzz cut', ar: 'حلاقة قصيرة جدّاً', d: ['Clippers all over', 'بالماكينة على كامل الرأس'] },
  { id: 'long', kind: 'hair', price: 12, en: 'Trim, keep the length', ar: 'تهذيب مع الحفاظ على الطول', d: ['Tidy the ends', 'تسوية الأطراف'] },
  { id: 'clean', kind: 'beard', price: 8, en: 'Traditional shave', ar: 'حلاقة اللحية بالموس', d: ['Hot towel and straight razor', 'منشفة ساخنة وموس'] },
  { id: 'trimmed', kind: 'beard', price: 6, en: 'Beard trim', ar: 'تحسين اللحية', d: ['Shape and line-up', 'تشكيل وتحديد'] },
  { id: 'full', kind: 'beard', price: 5, en: 'Grow it: full beard care', ar: 'العناية باللحية الكاملة', d: ['Oil and comb, no cut', 'زيت ومشط دون قصّ'] },
];
function Barber({ v }) {
  const look = useGame((s) => s.look) || {};
  const coins = useGame((s) => s.coins);
  const [busy, setBusy] = useState(null);
  const go = (c) => {
    const s = useGame.getState();
    if (s.coins < c.price) { s.toast(L('Not enough dinars', 'لا يكفي رصيدك'), `${c.price} ${DT()}`, 'accident'); return; }
    setBusy(c.id);
    setTimeout(() => {
      useGame.setState((st) => ({ coins: Math.round((st.coins - c.price) * 1000) / 1000, look: { ...(st.look || {}), [c.kind]: c.id } }));
      window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
      useGame.getState().toast(L('Looking sharp!', 'بالصحّة!'), L(`${c.en} · ${c.price} DT`, `${c.ar} · ${c.price} د.ت`), 'unlock');
      setBusy(null);
    }, 1600);
  };
  return (
    <Sheet title={L('Barber', 'الحلّاق')} kicker={venueName(v)} icon={Scissors}>
      <p className="muted">{L(`Now: ${CUTS.find((c) => c.id === look.hair)?.en || 'curly quiff'} · ${CUTS.find((c) => c.id === look.beard)?.en || 'clean-shaven'}`, `الآن: ${CUTS.find((c) => c.id === look.hair)?.ar || 'تسريحة مرفوعة'} · ${CUTS.find((c) => c.id === look.beard)?.ar || 'دون لحية'}`)}</p>
      {['hair', 'beard'].map((k) => (
        <div key={k}>
          <h4 className="barber-h">{k === 'hair' ? L('Hair', 'الشعر') : L('Beard', 'اللحية')}</h4>
          <div className="barber-grid">
            {CUTS.filter((c) => c.kind === k).map((c) => (
              <button key={c.id} className={`barber-opt ${look[k] === c.id ? 'on' : ''}`} disabled={!!busy || coins < c.price} onClick={() => go(c)}>
                <b>{L(c.en, c.ar)}</b><small>{L(c.d[0], c.d[1])}</small><Price v={c.price} />
                {busy === c.id && <i className="barber-bar" />}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}

// ---- petrol station: pump, services, cashier shop
function FuelPump({ v }) {
  const P = useFuel((s) => s.pump);
  const R = useFuel((s) => s.receipt);
  const coins = useGame((s) => s.coins);
  if (!P) return null;
  const eng = engineOf(useGame.getState().car?.model || 'wallys_iris');
  const g = P.grade ? FUELS[P.grade] : null;
  const close = () => { closePump(); closeModal(); };
  const busy = P.active || P.done;
  return (
    <div className="v-modal" onClick={close}>
      <div className="v-sheet wide pump-sheet" onClick={(e) => e.stopPropagation()}>
        <header><span className="v-ic"><Icon as={Fuel} size={22} /></span><div><small>{venueName(v)}</small><b>{L(`Pump ${P.n}`, `المضخة ${P.n}`)}</b></div><button className="x" onClick={close} aria-label={L('Close', 'إغلاق')}><Icon as={X} size={17} /></button></header>
        <div className="pump-lcd" dir="ltr">
          <div><small>{g ? `${g.en} · ${g.ar}` : L('Choose a fuel', 'اختر الوقود')}</small><b className="amb">{g ? g.price.toFixed(3) : '-.---'}</b><i>TND / L</i></div>
          <div><small>{L('LITRES', 'لترات')}</small><b className="grn">{P.litres.toFixed(2)}</b><i>L</i></div>
          <div><small>{L('AMOUNT', 'المبلغ')}</small><b className="red">{P.total.toFixed(3)}</b><i>TND</i></div>
        </div>
        <p className="muted">{L(`Tank ${care.fuel.toFixed(1)} / ${eng.tank} L · this car takes ${eng.fuel === 'diesel' ? 'Diesel or Diesel 50' : 'Unleaded or Super Petrol'}`, `الخزّان ${care.fuel.toFixed(1)} / ${eng.tank} ل · هذه السيارة تستعمل ${eng.fuel === 'diesel' ? 'الديزل أو القازوال 50' : 'البنزين الخالي من الرصاص أو الممتاز'}`)}</p>
        <div className="pump-grades">
          {FUEL_KEYS.map((k) => (
            <button key={k} className={`grade ${P.grade === k ? 'on' : ''}`} style={{ '--g': FUELS[k].color }} disabled={busy} onClick={() => setGrade(k)}>
              <b>{L(FUELS[k].en, FUELS[k].ar)}</b><small>{FUELS[k].price.toFixed(3)} TND/L{!compatible(k) ? L(' · not for this car', ' · غير مناسب') : ''}</small>
            </button>
          ))}
        </div>
        <div className="pump-amounts">
          {AMOUNTS.map((a) => <button key={a} className={P.target === a ? 'on' : ''} disabled={busy || coins < a} onClick={() => setTarget(a)}>{a.toFixed(3)} <small>TND</small></button>)}
          <button className={P.target === 'full' ? 'on' : ''} disabled={busy || !P.grade} onClick={() => setTarget('full')}>{L('Full tank', 'خزّان ممتلئ')}{P.grade ? <small> ~{fullCost(P.grade).toFixed(3)}</small> : null}</button>
        </div>
        <div className="btn-row">
          {!P.active && !P.done && <button className="btn primary lg" disabled={!P.grade || !P.target} onClick={startPump}><Icon as={Fuel} size={18} />{L('Lift the nozzle and fill', 'ارفع المسدّس وابدأ التعبئة')}</button>}
          {P.active && <button className="btn lg" onClick={stopPump}><Icon as={X} size={18} />{L('Stop', 'توقّف')}</button>}
          {P.done && !P.paid && <>
            <button className="btn primary lg" onClick={() => payPump('card')}><Icon as={CreditCard} size={18} />{L(`Pay ${P.total.toFixed(3)} TND by card (TPE)`, `ادفع ${P.total.toFixed(3)} د.ت بالبطاقة`)}</button>
            <button className="btn lg" onClick={() => payPump('cash')}><Icon as={Banknote} size={18} />{L('Pay cash to the attendant', 'ادفع نقداً للعامل')}</button>
          </>}
        </div>
        {P.paid && R && R.kind === 'fuel' && (
          <div className="receipt">
            <b className="rc-brand" style={{ color: FUEL_BRANDS[v.brand].bg === '#ffffff' ? FUEL_BRANDS[v.brand].fg : FUEL_BRANDS[v.brand].bg }}>{FUEL_BRANDS[v.brand].name}</b>
            <small>{venueName(v)} · {L('Pump', 'مضخة')} {R.pump}</small>
            <small>{fmtDate(new Date(R.at))} · {L('Ticket', 'وصل')} #{R.no}</small>
            <ul><li><span>{FUELS[R.grade].en}</span><span>{FUELS[R.grade].price.toFixed(3)} TND/L</span></li><li><span>{L('Litres', 'لترات')}</span><span>{R.litres.toFixed(2)} L</span></li></ul>
            <div><span>TOTAL (TND)</span><b>{R.total.toFixed(3)}</b></div>
            <small>{R.method === 'card' ? L('Paid by card · TPE', 'دفع بالبطاقة') : L('Paid cash', 'دفع نقداً')}</small>
          </div>
        )}
      </div>
    </div>
  );
}
function ServiceModal({ v, keys }) {
  const J = useFuel((s) => s.job);
  const coins = useGame((s) => s.coins);
  const mine = J && J.venue === v.id && keys.includes(J.key) ? J : null;
  const view = jobView(mine);
  const eng = engineOf(useGame.getState().car?.model || 'wallys_iris');
  const tyres = view?.tyres || care.tyres;
  const icon = SERVICES[keys[0]].kind === 'air' ? Gauge : SERVICES[keys[0]].kind === 'oil' ? Wrench : SprayCan;
  return (
    <Sheet title={L(SERVICES[keys[0]].kind === 'oil' ? 'Oil change' : SERVICES[keys[0]].kind === 'air' ? 'Air station' : SERVICES[keys[0]].kind === 'vacuum' ? 'Vacuum' : 'Car wash', SERVICES[keys[0]].kind === 'oil' ? 'فيدانج' : SERVICES[keys[0]].kind === 'air' ? 'محطة الهواء' : SERVICES[keys[0]].kind === 'vacuum' ? 'المكنسة' : 'غسل السيارات')} kicker={venueName(v)} icon={icon}>
      {SERVICES[keys[0]].kind === 'air' && (
        <div className="tyre-grid" dir="ltr">
          {['FL', 'FR', 'RL', 'RR'].map((t, i) => <div key={t} className={tyres[i] < eng.psi - 0.45 ? 'low' : ''}><small>{t}</small><b>{tyres[i].toFixed(2)}</b><i>bar</i></div>)}
          <p>{L(`Calibrator target: ${eng.psi.toFixed(1)} bar`, `الضغط المطلوب: ${eng.psi.toFixed(1)} بار`)}</p>
        </div>
      )}
      {SERVICES[keys[0]].kind === 'wash' && <p className="muted">{L(`Car cleanliness: ${Math.round((1 - care.dirt) * 100)}%`, `نظافة السيارة: ${Math.round((1 - care.dirt) * 100)}%`)}</p>}
      {SERVICES[keys[0]].kind === 'oil' && <p className="muted">{L(`Oil life: ${Math.round(care.oil * 100)}%`, `صلاحية الزيت: ${Math.round(care.oil * 100)}%`)}</p>}
      {mine ? (
        <div className="svc-run">
          <b>{L(SERVICES[mine.key].en, SERVICES[mine.key].ar)}{view?.phase ? ` · ${PHASES[view.phase] ? L(PHASES[view.phase][0], PHASES[view.phase][1]) : view.phase}` : ''}</b>
          <div className="bar"><span><i style={{ width: `${Math.round(view.u * 100)}%` }} /></span></div>
          {mine.done && <button className="btn primary" onClick={() => { useFuel.setState({ job: null }); closeModal(); }}>{L('Done', 'تمّ')}</button>}
        </div>
      ) : (
        <div className="barber-grid">
          {keys.map((k) => (
            <button key={k} className="barber-opt" disabled={coins < SERVICES[k].price} onClick={() => startService(v, k)}>
              <b>{L(SERVICES[k].en, SERVICES[k].ar)}</b><small>{L(SERVICES[k].d[0], SERVICES[k].d[1])}</small><Price v={SERVICES[k].price} />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
const PHASES = { soak: ['pre-soak', 'نقع'], foam: ['active foam', 'رغوة'], brush: ['brushes', 'فرش'], wax: ['wax', 'شمع'], dry: ['drying', 'تجفيف'], water: ['water', 'ماء'] };
const SHOP_ROWS = [...AISLES.car.items, ...AISLES.drinks.items.filter((r) => ['safia', 'boga_lemon', 'energy'].includes(r[0])), ...AISLES.snacks.items.slice(0, 4)];
function FuelShop({ v }) {
  return (
    <Sheet title={L('Station shop · cashier', 'متجر المحطة · الصندوق')} kicker={venueName(v)} icon={CreditCard} wide>
      <p className="muted">{L('Pay by card at the TPE terminal', 'الدفع بالبطاقة عبر جهاز الدفع الإلكتروني')}</p>
      <div className="prod-grid">
        {SHOP_ROWS.map((row) => {
          const it = itemOf(row);
          return (
            <div key={it.id} className="prod">
              <Pack row={row} />
              <div><b>{L(it.en, it.ar)}</b><Price v={it.price} /></div>
              <div className="qty"><button onClick={() => buyDirect(it, v, it.price)} aria-label={L('Buy', 'اشترِ')}><Icon as={CreditCard} size={14} /></button></div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function ReceiptView({ v }) {
  const r = useVenue((s) => s.receipt);
  if (!r) return null;
  const br = BRANDS[v.brand];
  return (
    <Sheet title={L('Receipt', 'وصل الشراء')} kicker={venueName(v)} icon={Receipt}>
      <div className="receipt">
        <b className="rc-brand" style={{ color: br?.bg === '#ffffff' ? br.fg : br?.bg }}>{br?.name}</b><small>{br?.ar} · {venueName(v)}</small>
        <small>{fmtDate(new Date(r.at))} · {L('Ticket', 'وصل')} #{r.no}</small>
        <ul>{r.items.map((b) => <li key={b.id}><span>{b.qty} × {L(b.en, b.ar)}</span><span>{(b.qty * b.price).toFixed(3)}</span></li>)}</ul>
        <div><span>{L('TOTAL (TND)', 'المجموع (د.ت)')}</span><b>{r.total.toFixed(3)}</b></div>
        <small>{L('Thank you for your visit', 'شكراً لزيارتكم')}</small>
      </div>
      <div className="btn-row"><button className="btn" onClick={closeModal}>{L('Done', 'تمّ')}</button></div>
    </Sheet>
  );
}
function Merchant({ v, trade, title, rows, icon, key0 }) {
  const coins = useGame((s) => s.coins);
  const bargained = useVenue((s) => s.bargained);
  return (
    <Sheet title={title} kicker={venueName(v)} icon={icon} wide>
      <div className="prod-grid">
        {rows.map((row) => {
          const it = itemOf(row), k = `${key0}:${it.id}`, b = bargained[k], price = b ? b.price : it.price;
          return (
            <div key={it.id} className="prod">
              <span className="pack" style={{ background: it.color }} />
              <div><b>{L(it.en, it.ar)}</b>{b && b.off ? <><s>{it.price}</s> <Price v={price} /></> : <Price v={price} />}{b && <small className="haggle">{b.off ? L(`You haggled ${Math.round(b.off * 100)}% off`, `تفاوضت على تخفيض ${Math.round(b.off * 100)}%`) : L('"Last price, my friend!"', '«آخر سوم يا صاحبي!»')}</small>}</div>
              <div className="qty">
                {trade && !b && <button className="btn sm ghost" onClick={() => bargain(k, it.price)}><Icon as={Handshake} size={14} />{L('Haggle', 'فاصل')}</button>}
                <button className="btn sm" disabled={coins < price} onClick={() => buyDirect(it, v, price)}>{L('Buy', 'اشترِ')}</button>
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
function TicketOffice({ v, preselect, view }) {
  const coins = useGame((s) => s.coins);
  useGame((s) => s.tickets);
  const mode = v.type === 'bus' ? 'bus' : 'louage';
  const list = mode === 'bus' ? busDestinations(v) : louageDestinations(v);
  const now = new Date();
  return (
    <Sheet title={view ? L('Departures', 'الرحلات') : L('Ticket office', 'شبّاك التذاكر')} kicker={venueName(v)} icon={Ticket} wide>
      <p className="muted">{mode === 'louage' ? L('Louages leave as soon as all 8 seats are taken. Buy your ticket, then walk to the bay showing your destination.', 'ينطلق اللواج حين تمتلئ المقاعد الثمانية. اقتنِ تذكرتك ثمّ توجّه إلى الرصيف الذي يحمل وجهتك.')
        : L('City and regional lines. Buy your ticket, then board the bus at its platform.', 'خطوط حضرية وجهوية. اقتنِ تذكرتك ثمّ اركب الحافلة من رصيفها.')}</p>
      <table className="dep-table">
        <thead><tr><th>{mode === 'bus' ? L('Line', 'الخط') : L('Bay', 'الرصيف')}</th><th>{L('Destination', 'الوجهة')}</th><th>{L('Departure', 'الانطلاق')}</th><th>{L('Fare', 'السعر')}</th><th /></tr></thead>
        <tbody>
          {list.map((d, i) => {
            const has = findTicket(mode, v.id, d.id);
            const dep = new Date(now.getTime() + (8 + i * 7) * 60000);
            return (
              <tr key={d.id} className={preselect === d.id ? 'pre' : ''}>
                <td>{mode === 'bus' ? d.line : i + 1}</td>
                <td><b>{destName(d)}</b></td>
                <td>{mode === 'bus' ? dep.toTimeString().slice(0, 5) : L('when full', 'عند الامتلاء')}</td>
                <td><Price v={d.price} /></td>
                <td>{view ? null : has ? <span className="tr-ok"><Icon as={Ticket} size={13} />{L('Ticket held', 'لديك تذكرة')}</span> : <button className="btn sm primary" disabled={coins < d.price} onClick={() => buyTicket(mode, v, d)}>{L('Buy', 'اشترِ')}</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Sheet>
  );
}
// ---- roadside bus stop: the towns of this line, fare paid on boarding
function BusStopPick({ id }) {
  const b = BUS_STOPS.find((x) => x.id === id);
  if (!b) return null;
  const rt = BUS_ROUTES[b.route];
  const list = rt.nodes.filter((n) => n !== b.town).map((n) => { const [x, z] = ROAD_NODES[n]; const d = Math.hypot(x - b.x, z - b.z); return { id: n, x, z, d, price: fare('bus', d) }; });
  const go = (d) => {
    closeModal();
    if (!payFare(d.price)) return;
    const lx = b.x - b.nx * 6.2, lz = b.z - b.nz * 6.2;
    startRide({ mode: 'bus', model: 'bus', color: '#f4f4f2', plate: 11, from: { x: lx, z: lz }, to: { x: d.x, z: d.z, name: stopName(d.id) }, fare: d.price, payOnArrival: false });
  };
  return (
    <Sheet title={L(`Line ${rt.line}`, `الخط ${rt.line}`)} kicker={L(`Bus stop · ${stopName(b.town)} · ticket on board`, `محطة حافلات · ${stopName(b.town)} · التذكرة على متن الحافلة`)} icon={Bus} wide>
      <p className="muted">{rt.nodes.map(stopName).join(' · ')}</p>
      <div className="prod-grid">
        {list.map((d) => (
          <button key={d.id} className="prod dest" onClick={() => go(d)}>
            <Icon as={MapPin} size={18} /><div><b>{stopName(d.id)}</b><small>{L(`${d.price} DT`, `${d.price} د.ت`)}</small></div>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function TaxiPick({ v, onPick, title }) {
  const list = taxiDestinations(v).slice(0, 12);
  return (
    <Sheet title={L('Where to?', 'إلى أين؟')} kicker={title || L('Yellow taxi · metered fare, paid on arrival', 'تاكسي أصفر · الأجرة بالعدّاد وتُدفع عند الوصول')} icon={Car} wide>
      <div className="prod-grid">
        {list.map((d) => (
          <button key={d.id} className="prod dest" onClick={() => { closeModal(); onPick(d); }}>
            <Icon as={MapPin} size={18} /><div><b>{destName(d)}</b><small>{L(`about ${d.price} DT`, `حوالي ${d.price} د.ت`)}</small></div>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export default function VenueHUD() {
  const modal = useVenue((s) => s.modal);
  const v = modal && VENUE_BY_ID[modal.venue];
  // on foot or riding as a passenger the driving dash (speedometer, drive modes, speed limit) steps aside
  const foot = useFoot((s) => s.active), riding = useRide((s) => !!s.ride);
  useEffect(() => { document.body.classList.toggle('on-foot', foot || riding); return () => document.body.classList.remove('on-foot'); }, [foot, riding]);
  return (
    <>
      <Prompt />
      <RideCard />
      {modal && v && modal.type === 'aisle' && <Aisle v={v} aisle={modal.aisle} />}
      {modal && v && modal.type === 'checkout' && <Checkout v={v} />}
      {modal && v && modal.type === 'receipt' && <ReceiptView v={v} />}
      {modal && v && modal.type === 'souk' && <Merchant v={v} trade title={L(SOUK_TRADES[modal.trade].en, SOUK_TRADES[modal.trade].ar)} rows={SOUK_TRADES[modal.trade].items} icon={Store} key0={`${v.id}:${modal.trade}`} />}
      {modal && modal.type === 'busstop' && <BusStopPick id={modal.stop} />}
      {modal && v && modal.type === 'pump' && <FuelPump v={v} />}
      {modal && v && modal.type === 'service' && <ServiceModal v={v} keys={modal.keys} />}
      {modal && v && modal.type === 'fuelshop' && <FuelShop v={v} />}
      {modal && v && modal.type === 'barber' && <Barber v={v} />}
      {modal && v && modal.type === 'cafe' && <Merchant v={v} title={L(SNACKS.en, SNACKS.ar)} rows={SNACKS.items} icon={Coffee} key0={`${v.id}:cafe`} />}
      {modal && v && modal.type === 'ticket' && <TicketOffice v={v} preselect={modal.preselect} view={modal.view} />}
      {modal && v && modal.type === 'taxi' && <TaxiPick v={v} onPick={modal.onPick} title={modal.title} />}
    </>
  );
}
void name2; void isAr;
