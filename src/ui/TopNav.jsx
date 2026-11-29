import { useState } from 'react';
import Logo from './Logo.jsx';
import { useGame } from '../store/useGame.js';
import { LEVELS } from '../data/rewards.js';
import { TOTAL_MISSIONS } from '../data/missions.js';
import { Icon, NAV_ICONS, Menu, X, Coins, Award, ListChecks } from './icons.jsx';
import { L, DT, useLang, setLang } from '../i18n/core.js';
import { Languages } from 'lucide-react';

const ITEMS = () => [
  ['drive', L('Drive', 'قيادة')], ['map', L('Map', 'الخريطة')], ['missions', L('Missions', 'المهام')], ['garage', L('Garage', 'المرآب')], ['progress', L('Progress', 'التقدّم')], ['settings', L('Settings', 'الإعدادات')],
];

// EN / العربية switch: instant, remembered in this browser
export function LangSwitch({ className = '' }) {
  const lang = useLang((s) => s.lang);
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={L('Language', 'اللغة')}>
      <Icon as={Languages} size={15} />
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} lang="en" aria-pressed={lang === 'en'}>EN</button>
      <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')} lang="ar" aria-pressed={lang === 'ar'}>العربية</button>
    </div>
  );
}

// compact toggle for the top bar: shows the other language
function LangToggle() {
  const lang = useLang((s) => s.lang);
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <button className="chip lang-toggle" onClick={() => setLang(other)} lang={other} title={lang === 'ar' ? 'English' : 'العربية'} aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}>
      <Icon as={Languages} size={15} className="gold" />{lang === 'ar' ? 'EN' : 'ع'}
    </button>
  );
}

export default function TopNav() {
  const panel = useGame((s) => s.panel);
  const coins = useGame((s) => s.coins);
  const xp = useGame((s) => s.xp);
  const done = useGame((s) => Object.keys(s.progress).length);
  const openPanel = useGame((s) => s.openPanel);
  const closePanel = useGame((s) => s.closePanel);
  const [open, setOpen] = useState(false);
  const lv = LEVELS(xp);
  const go = (id) => { setOpen(false); id === 'drive' ? (closePanel(), useGame.getState().setHero(false)) : panel === id ? closePanel() : openPanel(id); };
  return (
    <header className="topnav">
      <button className="logo-btn" onClick={() => go('drive')} aria-label={L('CARTHAGO home', 'الصفحة الرئيسية')}><Logo /></button>
      <nav className={`nav-items ${open ? 'open' : ''}`}>
        {ITEMS().map(([id, label]) => (
          <button key={id} className={`nav-btn ${(panel === id || (id === 'drive' && !panel)) ? 'active' : ''}`} onClick={() => go(id)}>
            <Icon as={NAV_ICONS[id]} size={17} className="nav-ic" />{label}
          </button>
        ))}
        <LangSwitch className="in-menu" />
      </nav>
      <div className="nav-stats">
        <LangToggle />
        <div className="chip" title={L('Dinars', 'الدينارات')}><Icon as={Coins} size={15} className="gold" />{coins.toLocaleString('en-US')} <span className="gold cur">{DT()}</span></div>
        <div className="chip lv" title={L('Driver level', 'مستوى السائق')}><Icon as={Award} size={15} className="gold" />{L('LV', 'م')} {lv.level}<span className="mini-bar"><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></span></div>
        <div className="chip hide-sm" title={L('Missions completed', 'المهام المنجزة')}><Icon as={ListChecks} size={15} className="gold" />{done}/{TOTAL_MISSIONS}</div>
        <button className="burger" onClick={() => setOpen((o) => !o)} aria-label={L('Menu', 'القائمة')}><Icon as={open ? X : Menu} size={20} /></button>
      </div>
    </header>
  );
}
