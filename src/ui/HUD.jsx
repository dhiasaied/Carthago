import { useEffect, useRef, useState } from 'react';
import { vehicle } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';
import { GOV_BY_ID, GOVERNORATES } from '../data/governorates.js';
import { PLACES, GOV_SHAPES, polysToPath } from '../data/geo.js';
import { MISSION_BY_ID, CATEGORIES } from '../data/missions.js';
import { MODES } from '../three/Car.jsx';
import { GOV_PATHS } from './TunisiaMap.jsx';
import EmergencyHUD from './EmergencyHUD.jsx';
import TrafficHUD from './TrafficHUD.jsx';
import VenueHUD from './VenueHUD.jsx';
import MonumentPanel from './MonumentPanel.jsx';
import { MONUMENT_SITES } from '../data/monumentSites.js';
import { MONUMENTS } from '../data/monuments.js';
import { Icon, CAT_ICONS } from './icons.jsx';
import { MapPin, ChevronRight, ChevronLeft, RotateCcw, X, Navigation, Video } from 'lucide-react';
import { L, isAr, KM, M } from '../i18n/core.js';
import { VENUES, VENUE_BY_ID } from '../data/venues.js';
import { venueName } from '../game/venueState.js';
import Phone from './Phone.jsx';
import { care, fuelCan } from '../game/carcare.js';
import { Fuel, Droplet, CircleDot, Sparkles } from 'lucide-react';

// live (language-aware) name of a saved GPS target: places and monuments are looked up by position
export function placeName(t) {
  if (!t) return '';
  for (const list of PLACES) for (const p of list) if (Math.abs(p.x - t.x) < 1 && Math.abs(p.z - t.z) < 1) return p.name;
  if (t.kind === 'monument' && MONUMENTS[t.gov]) return MONUMENTS[t.gov].title;
  if (t.kind === 'venue' && VENUE_BY_ID[t.id]) return venueName(VENUE_BY_ID[t.id]);
  return t.name;
}

const useRaf = (fn) => {
  useEffect(() => {
    let id;
    const loop = (t) => { fn(t); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
};
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
export const fmtDist = (u) => (u > 1000 ? `${(u / 1000).toFixed(1)} ${KM()}` : `${Math.round(u)} ${M()}`);

// ---- speedometer: 270° gauge, 0-320 km/h
const R = 78, A0 = 135, SWEEP = 270, MAXK = 320;
const polar = (deg, r) => [100 + Math.cos((deg * Math.PI) / 180) * r, 100 + Math.sin((deg * Math.PI) / 180) * r];
const arc = (a0, a1, r) => { const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r); return `M${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1},${y1}`; };

function Speedometer() {
  const needle = useRef(), num = useRef(), gear = useRef(), prog = useRef(), boost = useRef(), rpm = useRef();
  const fuel = useRef(), fuelL = useRef(), warn = useRef(), canBtn = useRef();
  const units = useGame((s) => s.settings.units);
  const mode = useGame((s) => s.speedMode);
  const setSpeedMode = useGame((s) => s.setSpeedMode);
  const sm = useRef(0);
  useRaf(() => {
    sm.current += (vehicle.kmh - sm.current) * 0.2;
    const k = sm.current;
    const v = units === 'mph' ? k * 0.621 : k;
    const deg = A0 + (Math.min(k, MAXK) / MAXK) * SWEEP;
    needle.current?.setAttribute('transform', `rotate(${deg} 100 100)`);
    if (num.current) num.current.textContent = Math.round(v);
    if (gear.current) gear.current.textContent = vehicle.gear;
    prog.current?.setAttribute('d', arc(A0, Math.max(A0 + 0.1, deg), R));
    if (boost.current) { boost.current.style.width = `${vehicle.boost * 100}%`; boost.current.classList.toggle('on', vehicle.boosting); }
    if (rpm.current) rpm.current.style.width = `${vehicle.rpm * 100}%`;
    if (fuel.current) {
      const f = Math.max(0, Math.min(1, (vehicle.fuel || 0) / (vehicle.tank || 45)));
      fuel.current.style.width = `${f * 100}%`; fuel.current.classList.toggle('low', f < 0.12);
      if (fuelL.current) fuelL.current.textContent = `${(vehicle.fuel || 0).toFixed(1)} L`;
      const w = []; if (vehicle.tyreGrip < 1) w.push('tyre'); if (care.oil < 0.12) w.push('oil'); if (care.dirt > 0.7) w.push('dirt');
      if (warn.current) warn.current.dataset.w = w.join(' ');
      if (canBtn.current) canBtn.current.style.display = vehicle.fuel > 0 ? 'none' : '';
    }
  });
  const ticks = [];
  for (let i = 0; i <= 32; i++) {
    const deg = A0 + (i / 32) * SWEEP;
    const big = i % 4 === 0;
    const [x0, y0] = polar(deg, big ? 64 : 68), [x1, y1] = polar(deg, 72);
    ticks.push(<line key={i} x1={x0} y1={y0} x2={x1} y2={y1} className={big ? 'tk big' : 'tk'} />);
    if (big) { const [tx, ty] = polar(deg, 53); ticks.push(<text key={'t' + i} x={tx} y={ty} className="tk-l">{(i / 32) * MAXK}</text>); }
  }
  return (
    <div className="speedo">
      <svg viewBox="0 0 200 200">
        <defs>
          <linearGradient id="spg" x1="0" x2="1"><stop offset="0" stopColor="#f6dc93" /><stop offset="0.6" stopColor="#ff7b00" /><stop offset="1" stopColor="#e70013" /></linearGradient>
        </defs>
        <circle cx="100" cy="100" r="92" className="sp-bg" />
        <path d={arc(A0, A0 + SWEEP, R)} className="sp-track" />
        <path ref={prog} className="sp-prog" stroke="url(#spg)" />
        <path d={arc(A0 + SWEEP * 0.78, A0 + SWEEP, 72)} className="sp-red" />
        {ticks}
        <g ref={needle}><line x1="100" y1="100" x2="172" y2="100" className="sp-needle" /></g>
        <circle cx="100" cy="100" r="7" className="sp-hub" />
        <text x="100" y="128" ref={num} className="sp-num">0</text>
        <text x="100" y="146" className="sp-unit">{units === 'mph' ? L('MPH', 'ميل/س') : L('KM/H', 'كم/س')}</text>
        <text x="100" y="80" ref={gear} className="sp-gear">N</text>
      </svg>
      <div className="sp-bars">
        <div className="bar"><label>{L('RPM', 'الدوران')}</label><span><i ref={rpm} /></span></div>
        <div className="bar boost"><label>{L('NITRO', 'نيترو')}</label><span><i ref={boost} /></span></div>
        <div className="bar fuel"><label>{L('FUEL', 'وقود')}</label><span><i ref={fuel} /></span><em ref={fuelL} /></div>
        <div className="care-warn" ref={warn}>
          <span className="w-tyre" title={L('Low tyre pressure', 'ضغط العجلات منخفض')}><Icon as={CircleDot} size={13} /></span>
          <span className="w-oil" title={L('Oil change due', 'حان تغيير الزيت')}><Icon as={Droplet} size={13} /></span>
          <span className="w-dirt" title={L('Car needs a wash', 'السيارة تحتاج غسلاً')}><Icon as={Sparkles} size={13} /></span>
        </div>
        <button className="fuel-can" ref={canBtn} style={{ display: 'none' }} onClick={fuelCan}><Icon as={Fuel} size={14} />{L('Fuel can · 15 DT', 'جرّة وقود · 15 د.ت')}</button>
      </div>
      <div className="modes">
        {Object.entries(MODES).map(([id, m]) => (
          <button key={id} className={mode === id ? 'on' : ''} onClick={() => setSpeedMode(id)}>{m.label}</button>
        ))}
      </div>
    </div>
  );
}

function MiniMap() {
  const svg = useRef(), car = useRef();
  const gps = useGame((s) => s.gps);
  const discovered = useGame((s) => s.discovered);
  const route = useRef();
  useRaf(() => {
    const S = 1300;
    svg.current?.setAttribute('viewBox', `${vehicle.x - S / 2} ${vehicle.z - S / 2} ${S} ${S}`);
    car.current?.setAttribute('transform', `translate(${vehicle.x},${vehicle.z}) rotate(${(-vehicle.heading * 180) / Math.PI + 180})`);
    const r = vehicle.route;
    if (route.current) route.current.setAttribute('d', r && r.length ? `M${vehicle.x},${vehicle.z}L` + r.map(([x, z]) => `${x},${z}`).join('L') : '');
  });
  return (
    <div className="minimap" onClick={() => useGame.getState().openPanel('map')} title={L('Open map (M)', 'افتح الخريطة (M)')}>
      <svg ref={svg}>
        {GOVERNORATES.map((g, i) => <path key={g.id} d={GOV_PATHS[i]} className={`mm-gov ${discovered.includes(g.id) ? 'disc' : ''}`} />)}
        <path ref={route} className="mm-route" />
        {VENUES.map((v) => <circle key={v.id} cx={v.x} cy={v.z} r="16" className={`mm-venue ${v.type}`} />)}
        {MONUMENT_SITES.map((m) => <rect key={m.gov} x={m.x - 22} y={m.z - 22} width="44" height="44" className="mm-mon" transform={`rotate(45 ${m.x} ${m.z})`} />)}
        {gps && <circle cx={gps.x} cy={gps.z} r="30" className="mm-gps" />}
        <g ref={car}><path d="M0,-34 L22,26 L0,14 L-22,26 Z" className="mm-car" /></g>
      </svg>
      <div className="mm-n">{L('N', 'ش')}</div>
    </div>
  );
}

function LocationCard() {
  const gov = useGame((s) => GOV_BY_ID[s.currentGov]);
  const [near, setNear] = useState(null);
  const t = useRef(0);
  useRaf((now) => {
    if (now - t.current < 600) return;
    t.current = now;
    const list = PLACES[vehicle.govIndex] || [];
    let best = null, bd = Infinity;
    list.forEach((p) => { const d = Math.hypot(p.x - vehicle.x, p.z - vehicle.z); if (d < bd) { bd = d; best = p; } });
    setNear(best ? { name: best.name, d: bd } : null);
  });
  if (!gov) return null;
  return (
    <div className="loc-card">
      <div className="loc-k">{L('CURRENT LOCATION', 'الموقع الحالي')}</div>
      <div className="loc-name">{gov.name}{!isAr() && <span className="ar">{gov.ar}</span>}</div>
      <div className="loc-sub">{gov.capital} · {gov.region}</div>
      {near && <div className="loc-near"><Icon as={MapPin} size={14} className="gold" />{near.d < 60 ? L('At', 'في') : L('Near', 'قرب')} {near.name}{near.d >= 60 && <em> · {fmtDist(near.d)}</em>}</div>}
    </div>
  );
}

function MissionTracker() {
  const active = useGame((s) => s.active);
  const cancel = useGame((s) => s.cancelMission);
  const restart = useGame((s) => s.restartMission);
  const timer = useRef(), dist = useRef(), sig = useRef(), hold = useRef(), cd = useRef();
  const m = active ? MISSION_BY_ID[active.id] : null;
  useRaf(() => {
    const a = useGame.getState().active;
    if (!a) return;
    const mm = MISSION_BY_ID[a.id];
    const now = performance.now();
    if (cd.current) {
      const left = (a.countdownEnd - now) / 1000;
      cd.current.textContent = a.status === 'countdown' ? (left > 0 ? Math.ceil(left) : L('GO', 'انطلق')) : '';
      cd.current.style.display = a.status === 'countdown' ? 'block' : 'none';
    }
    const el = a.status === 'running' ? (now - a.startTime) / 1000 : 0;
    if (timer.current) {
      if (mm.timeLimit) {
        const rem = Math.max(0, mm.timeLimit - el);
        timer.current.textContent = fmtTime(rem);
        timer.current.classList.toggle('warn', rem < 10);
      } else timer.current.textContent = fmtTime(el);
    }
    if (dist.current) dist.current.textContent = vehicle.nav ? `${vehicle.nav.label || L('Target', 'الهدف')} · ${fmtDist(vehicle.nav.dist)}` : '';
    if (sig.current) {
      const d = vehicle.signal;
      const lvl = d == null ? 0 : Math.max(0, Math.min(5, Math.round(5 - d / 30)));
      sig.current.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('') + `<b>${d == null ? '' : d < 30 ? L('VERY HOT', 'ساخن جدّاً') : d < 70 ? L('WARM', 'دافئ') : d < 150 ? L('COOL', 'بارد') : L('COLD', 'بارد جدّاً')}</b>`;
    }
    if (hold.current) { hold.current.style.setProperty('--p', vehicle.hold); hold.current.style.opacity = vehicle.hold > 0 ? 1 : 0; }
  });
  if (!m) return null;
  const cat = CATEGORIES[m.category];
  const total = m.kind === 'hidden' ? m.items.length : m.checkpoints.length;
  const progress = m.kind === 'hidden' ? active.collected.length : m.anyOrder ? active.visited.length : active.idx;
  const objective = m.kind === 'hidden' ? m.objectives[0]
    : m.anyOrder ? `${L('Visit', 'زُر')}: ${m.checkpoints.filter((_, i) => !active.visited.includes(i)).map((c) => c.label).join(L(', ', '، '))}`
    : m.checkpoints[active.idx]?.label || L('Finish', 'خطّ الوصول');
  return (
    <>
      <div className="tracker">
        <div className="tr-head">
          <span className="tr-cat" style={{ color: cat.color }}><Icon as={CAT_ICONS[m.category]} size={14} />{cat.label}</span>
          <span className="tr-gov">{m.govName}</span>
        </div>
        <div className="tr-title">{m.title}</div>
        <div className="tr-obj"><Icon as={isAr() ? ChevronLeft : ChevronRight} size={15} className="gold" />{objective}</div>
        {active.trapMsg && <div className="tr-trap">{active.trapMsg}</div>}
        <div className="tr-row">
          <span className="tr-time" ref={timer}>0:00.0</span>
          <span className="tr-prog">{progress}/{total}</span>
          {m.maxHits != null && <span className="tr-hits">{L('HITS', 'اصطدامات')} {Math.max(0, vehicle.hits - active.hitsAtStart)}/{m.maxHits}</span>}
        </div>
        <div className="tr-bar"><i style={{ width: `${(progress / total) * 100}%` }} /></div>
        <div className="tr-dist" ref={dist} />
        {m.kind === 'hidden' && <div className="signal" ref={sig} />}
        <div className="tr-actions">
          <button onClick={restart}><Icon as={RotateCcw} size={14} />{L('Restart', 'إعادة')}</button>
          <button onClick={cancel}><Icon as={X} size={14} />{L('Abandon', 'انسحاب')}</button>
        </div>
      </div>
      <div className="countdown" ref={cd} />
      <div className="hold-ring" ref={hold}><span>{L('HOLD FOR PHOTO', 'اثبت لالتقاط الصورة')}</span></div>
    </>
  );
}

function GpsBar() {
  const gps = useGame((s) => s.gps);
  const active = useGame((s) => s.active);
  const setGps = useGame((s) => s.setGps);
  const d = useRef();
  useRaf(() => { if (d.current && vehicle.nav) d.current.textContent = fmtDist(vehicle.nav.dist); });
  if (!gps || active) return null;
  return (
    <div className="gpsbar">
      <span className="gps-ic"><Icon as={Navigation} size={22} /></span>
      <div><small>{L('GPS DESTINATION', 'وجهة GPS')}</small><b>{placeName(gps)}</b></div>
      <span className="gps-d" ref={d} />
      <button onClick={() => setGps(null)} aria-label={L('Clear route', 'إلغاء المسار')}><Icon as={X} size={15} /></button>
    </div>
  );
}

function Compass() {
  const ref = useRef();
  useRaf(() => {
    if (!ref.current) return;
    const deg = (((Math.PI - vehicle.heading) * 180) / Math.PI + 360) % 360;
    ref.current.style.transform = `translateX(${-deg * 2}px)`;
  });
  const marks = [];
  for (let i = -360; i <= 720; i += 15) {
    const d = ((i % 360) + 360) % 360;
    const lab = { 0: L('N', 'ش'), 90: L('E', 'ق'), 180: L('S', 'ج'), 270: L('W', 'غ') }[d] || (d % 45 === 0 ? d : '');
    marks.push(<span key={i} style={{ left: i * 2 }} className={lab && typeof lab === 'string' ? 'card' : ''}>{lab || '·'}</span>);
  }
  return <div className="compass"><div className="cmp-strip" ref={ref}>{marks}</div><i className="cmp-mark" /></div>;
}

function Help() {
  const [show, setShow] = useState(() => { try { return !localStorage.getItem('carthago-help'); } catch { return true; } });
  if (!show) return <button className="help-btn" onClick={() => setShow(true)} aria-label={L('Controls', 'التحكّم')}>?</button>;
  return (
    <div className="help">
      <b>{L('CONTROLS', 'التحكّم')}</b>
      <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / {L('arrows · drive', 'الأسهم · القيادة')}</div>
      <div><kbd>Shift</kbd> {L('nitro', 'نيترو')} · <kbd>Space</kbd> {L('handbrake drift', 'انزلاق بفرامل اليد')}</div>
      <div><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> {L('eco / sport / turbo', 'اقتصادي / رياضي / توربو')}</div>
      <div><kbd>C</kbd> {L('camera', 'الكاميرا')} · <kbd>H</kbd> {L('horn', 'المنبّه')} · <kbd>M</kbd> {L('map', 'الخريطة')} · <kbd>J</kbd> {L('missions', 'المهام')}</div>
      <div><kbd>G</kbd> {L('garage', 'المرآب')} · <kbd>P</kbd> {L('progress', 'التقدّم')} · <kbd>R</kbd> {L('reset to road', 'العودة إلى الطريق')}</div>
      <button onClick={() => { setShow(false); try { localStorage.setItem('carthago-help', '1'); } catch { /* private mode */ } }}>{L('Got it', 'فهمت')}</button>
    </div>
  );
}

const CAM_NAMES = () => ({ chase: L('CHASE', 'مطاردة'), far: L('FAR', 'بعيدة'), hood: L('HOOD', 'الغطاء'), top: L('TOP', 'علوية'), cinematic: L('CINEMATIC', 'سينمائية') });

export default function HUD() {
  const minimap = useGame((s) => s.settings.minimap);
  const panel = useGame((s) => s.panel);
  const cam = useGame((s) => s.settings.camera);
  const cycle = useGame((s) => s.cycleCamera);
  if (panel === 'garage') return null;
  return (
    <div className="hud">
      <Compass />
      <div className="hud-left">
        <LocationCard />
        {minimap && <MiniMap />}
      </div>
      <MissionTracker />
      <EmergencyHUD />
      <TrafficHUD />
      <VenueHUD />
      <Phone />
      <MonumentPanel />
      <GpsBar />
      <div className="hud-right">
        <button className="cam-btn" onClick={cycle} title={L('Camera (C)', 'الكاميرا (C)')}><Icon as={Video} size={14} />{CAM_NAMES()[cam] || cam.toUpperCase()}</button>
        <Speedometer />
      </div>
      <Help />
    </div>
  );
}
