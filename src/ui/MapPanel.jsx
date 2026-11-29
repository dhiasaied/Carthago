import { useState } from 'react';
import Panel from './Panel.jsx';
import TunisiaMap from './TunisiaMap.jsx';
import { useGame } from '../store/useGame.js';
import { GOVERNORATES, GOV_BY_ID } from '../data/governorates.js';
import { PLACES } from '../data/geo.js';
import { MISSIONS_BY_GOV } from '../data/missions.js';
import { vehicle } from '../game/vehicleState.js';
import { MONUMENTS } from '../data/monuments.js';
import { SITE_BY_GOV } from '../data/monumentSites.js';
import { Icon, SPECIALTY_ICONS } from './icons.jsx';
import { Maximize2, Crosshair, CircleCheck, Circle, Flag, Navigation, Plane, BadgeCheck } from 'lucide-react';
import { L, isAr, KM } from '../i18n/core.js';
import { VENUES, BRANDS } from '../data/venues.js';
import { venueName } from '../game/venueState.js';
import { Store, Bus, ShoppingCart, CarTaxiFront, Scissors, Fuel } from 'lucide-react';

const FILL = { 'North-East': '#7c2b2b', 'North-West': '#3d5a35', 'Centre-East': '#24506b', 'Centre-West': '#6b5232', 'South-West': '#8a5a2b', 'South-East': '#7a3d25' };
const VENUE_ICON = { souk: Store, taxi: CarTaxiFront, collectif: CarTaxiFront, bus: Bus, louage: Bus, store: ShoppingCart, barber: Scissors, fuel: Fuel };
const VENUE_DESC = () => ({ souk: L('Traditional covered market', 'سوق تقليدي مسقوف'), taxi: L('Yellow taxis, metered fares', 'تاكسي أصفر بالعدّاد'), collectif: L('Shared taxis to nearby towns', 'تاكسي جماعي إلى المدن القريبة'), bus: L('City & regional buses, ticket office', 'حافلات حضرية وجهوية، شبّاك تذاكر'), louage: L('Louages to every region, ticket office', 'لواج إلى كلّ الجهات، شبّاك تذاكر'), barber: L('Haircuts, fades and traditional shaves', 'حلاقة الشعر وتحسين اللحية'), fuel: L('Fuel, air, car wash, oil change, shop', 'وقود وهواء وغسل وفيدانج ومتجر') });
const STEP = () => ({ reached: L('reached', 'الوصول'), photo: L('photo', 'الصورة'), souvenir: L('souvenir', 'التذكار') });

export default function MapPanel() {
  const sel = useGame((s) => s.selectedGov);
  const selectGov = useGame((s) => s.selectGov);
  const progress = useGame((s) => s.progress);
  const discovered = useGame((s) => s.discovered);
  const gps = useGame((s) => s.gps);
  const setGps = useGame((s) => s.setGps);
  const fastTravel = useGame((s) => s.fastTravel);
  const monProg = useGame((s) => s.monuments);
  const openPanel = useGame((s) => s.openPanel);
  const [zoom, setZoom] = useState(sel);
  const [colorBy, setColorBy] = useState('region');
  const g = GOV_BY_ID[sel];
  const gi = GOVERNORATES.findIndex((x) => x.id === sel);
  const missions = MISSIONS_BY_GOV[sel];
  const done = missions.filter((m) => progress[m.id]).length;
  const places = PLACES[gi];

  const fill = (gov) => {
    if (colorBy === 'progress') {
      const d = MISSIONS_BY_GOV[gov.id].filter((m) => progress[m.id]).length / 20;
      return `color-mix(in srgb, #e70013 ${Math.round(15 + d * 85)}%, #1a1d26)`;
    }
    if (colorBy === 'discovered') return discovered.includes(gov.id) ? '#2f6b4f' : '#262a33';
    return FILL[gov.regionKey || gov.region] || '#3a3a3a';
  };
  const pick = (id) => { selectGov(id); setZoom(id); };
  const gpsPlace = (p) => setGps({ x: p.x, z: p.z, name: `${p.name}, ${g.name}`, gov: g.id });
  const gpsMon = (id) => { const st = SITE_BY_GOV[id]; setGps({ x: st.souvenir.x, z: st.souvenir.z, name: MONUMENTS[id].title, gov: id, kind: 'monument' }); };
  const goPlace = (p) => fastTravel(p.x + 8, p.z + 8, Math.atan2(p.x - vehicle.x, p.z - vehicle.z), `${p.name}, ${g.name}`);

  return (
    <Panel title={L('Map of Tunisia', 'خريطة تونس')} kicker={L('24 governorates · الولايات', '24 ولاية')} className="map-panel">
      <div className="map-layout">
        <div className="map-wrap">
          <TunisiaMap selected={sel} onSelect={pick} zoomTo={zoom} fill={fill} places={sel} onPlace={gpsPlace} gps={gps}
            onMonument={(id) => { pick(id); gpsMon(id); }}
            monumentsDone={Object.fromEntries(Object.entries(monProg).map(([k, v]) => [k, !!v.done]))} />
          <div className="map-tools">
            <button onClick={() => setZoom(null)}><Icon as={Maximize2} size={14} />{L('Whole country', 'كامل البلاد')}</button>
            <button onClick={() => setZoom(sel)}><Icon as={Crosshair} size={14} />{L(`Zoom to ${g.name}`, `تكبير على ${g.name}`)}</button>
            <select value={colorBy} onChange={(e) => setColorBy(e.target.value)} aria-label={L('Colour map by', 'تلوين الخريطة حسب')}>
              <option value="region">{L('Colour: regions', 'التلوين: الأقاليم')}</option>
              <option value="progress">{L('Colour: mission progress', 'التلوين: تقدّم المهام')}</option>
              <option value="discovered">{L('Colour: discovered', 'التلوين: المكتشفة')}</option>
            </select>
          </div>
          <div className="map-legend">{L('Click a governorate · scroll to zoom · drag to pan · click a city dot to set GPS', 'انقر على ولاية · مرّر للتكبير · اسحب للتنقّل · انقر على نقطة مدينة لضبط GPS')}</div>
        </div>
        <aside className="gov-info stagger" key={sel}>
          <div className="gov-names">
            <h3>{g.name}</h3>
            <div className={isAr() ? 'sub-en' : 'ar big'}>{isAr() ? g.en : g.ar}</div>
          </div>
          <div className="gov-stats">
            <div><small>{L('Capital', 'مركز الولاية')}</small><b>{g.capital}</b></div>
            <div><small>{L('Region', 'الإقليم')}</small><b>{g.region}</b></div>
            <div><small>{L('Population', 'السكّان')}</small><b>{g.population.toLocaleString('en-US')}</b></div>
            <div><small>{L('Area', 'المساحة')}</small><b>{g.area.toLocaleString('en-US')} {KM()}²</b></div>
          </div>
          <p className="blurb">{g.blurb}</p>
          <div className="gov-progress">
            <div className="row"><span>{L('Missions', 'المهام')}</span><b>{done} / 20</b></div>
            <div className="bar"><i style={{ width: `${(done / 20) * 100}%` }} /></div>
            <div className="row small"><span>{discovered.includes(g.id) ? <><Icon as={CircleCheck} size={14} className="ok-ic" />{L('Discovered', 'مكتشفة')}</> : <><Icon as={Circle} size={14} />{L('Not yet discovered', 'لم تُكتشف بعد')}</>}</span></div>
          </div>
          <div className="btn-row">
            <button className="btn primary" onClick={() => openPanel('missions')}><Icon as={Flag} size={16} />{L('View 20 missions', 'عرض المهام العشرين')}</button>
            <button className="btn" onClick={() => gpsPlace(places[0])}><Icon as={Navigation} size={16} />{L(`GPS to ${places[0].name}`, `GPS إلى ${places[0].name}`)}</button>
            <button className="btn ghost" onClick={() => goPlace(places[0])}><Icon as={Plane} size={16} />{L('Fast travel', 'انتقال سريع')}</button>
          </div>
          {(() => {
            const mo = MONUMENTS[sel], st = SITE_BY_GOV[sel], pr = monProg[sel] || {};
            return (
              <div className="mon-mini">
                <h4><Icon as={SPECIALTY_ICONS[sel]} size={15} />{L('Entrance monument', 'نُصب المدخل')}</h4>
                <b>{mo.title}</b>
                <span>{mo.name}{!isAr() && <> · <i className="ar">{mo.ar}</i></>}</span>
                <div className="mon-steps">{['reached', 'photo', 'souvenir'].map((k) => <em key={k} className={pr[k] ? 'ok' : ''}><Icon as={pr[k] ? CircleCheck : Circle} size={13} />{STEP()[k]}</em>)}{pr.done && <em className="ok"><Icon as={BadgeCheck} size={13} />{L('complete', 'مكتمل')}</em>}</div>
                <div className="btn-row">
                  <button className="btn sm" onClick={() => gpsMon(sel)}><Icon as={Navigation} size={14} />{L('GPS to monument', 'GPS إلى النُّصب')}</button>
                  <button className="btn ghost sm" onClick={() => fastTravel(st.road.x, st.road.z, Math.atan2(st.x - st.road.x, st.z - st.road.z) + Math.PI / 2, mo.title)}><Icon as={Plane} size={14} />{L('Fast travel', 'انتقال سريع')}</button>
                </div>
              </div>
            );
          })()}
          <h4>{L('Cities & attractions', 'المدن والمعالم')}</h4>
          <ul className="places">
            {places.map((p, i) => (
              <li key={i}>
                <div><b>{p.name}</b><span>{p.desc}</span></div>
                <div className="pl-act">
                  <button onClick={() => gpsPlace(p)} title={L('Set GPS route', 'ضبط مسار GPS')} aria-label={L('Set GPS route', 'ضبط مسار GPS')}><Icon as={Navigation} size={16} /></button>
                  <button onClick={() => goPlace(p)} title={L('Fast travel', 'انتقال سريع')} aria-label={L('Fast travel', 'انتقال سريع')}><Icon as={Plane} size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
          <h4>{L('Stations, souks & shops', 'المحطّات والأسواق والمتاجر')}</h4>
          <ul className="places">
            {VENUES.filter((x) => x.gov === g.id).map((x) => (
              <li key={x.id}>
                <div><b><Icon as={VENUE_ICON[x.type]} size={14} /> {venueName(x)}</b><span>{x.type === 'store' ? L(BRANDS[x.brand].tag[0], BRANDS[x.brand].tag[1]) : VENUE_DESC()[x.type]}</span></div>
                <div className="pl-act">
                  <button onClick={() => setGps({ x: x.entry.x, z: x.entry.z, name: venueName(x), kind: 'venue', id: x.id })} title={L('Set GPS route', 'ضبط مسار GPS')} aria-label={L('Set GPS route', 'ضبط مسار GPS')}><Icon as={Navigation} size={16} /></button>
                  <button onClick={() => fastTravel(x.entry.x, x.entry.z, x.h + Math.PI / 2, venueName(x))} title={L('Fast travel', 'انتقال سريع')} aria-label={L('Fast travel', 'انتقال سريع')}><Icon as={Plane} size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
          <h4>{L('Local specialities', 'المنتوجات المحلّية')}</h4>
          <div className="tags">{g.specialties.map((x) => <span key={x}>{x}</span>)}</div>
        </aside>
      </div>
    </Panel>
  );
}
