import Panel from './Panel.jsx';
import { useGame, progressSnapshot } from '../store/useGame.js';
import { GOVERNORATES } from '../data/governorates.js';
import { MISSIONS_BY_GOV, TOTAL_MISSIONS, CATEGORIES, ALL_MISSIONS } from '../data/missions.js';
import { ACHIEVEMENTS, LEVELS } from '../data/rewards.js';
import { PhotoAlbum } from './MonumentPanel.jsx';
import { Icon, CAT_ICONS } from './icons.jsx';
import { Trophy, Lock, Medal, Gem } from 'lucide-react';
import { L, isAr, DT } from '../i18n/core.js';
import { collectibleName, isBadge } from '../i18n/collect.js';
import { ShoppingBag } from 'lucide-react';
import { AISLES, SOUK_TRADES, SNACKS } from '../data/products.js';
const ALL_PRODUCTS = [...Object.values(AISLES), ...Object.values(SOUK_TRADES), SNACKS].flatMap((c) => c.items);
const productName = (id) => { const r = ALL_PRODUCTS.find((x) => x[0] === id); return r ? L(r[1], r[2]) : id; };

export default function Progress() {
  const s = useGame();
  const snap = progressSnapshot(s);
  const pct = (snap.done / TOTAL_MISSIONS) * 100;
  const lv = LEVELS(s.xp);
  const C = 2 * Math.PI * 52;
  return (
    <Panel title={L('Progress', 'التقدّم')} kicker={L('Your journey across Tunisia', 'رحلتك عبر تونس')} className="progress-panel">
      <div className="dash stagger">
        <div className="ring-card">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" className="rg-bg" />
            <circle cx="60" cy="60" r="52" className="rg-fg" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 60 60)" />
          </svg>
          <div className="rg-txt"><b>{pct.toFixed(1)}%</b><span>{L('overall completion', 'نسبة الإنجاز')}</span></div>
        </div>
        <div className="tiles">
          <div><small>{L('Missions completed', 'المهام المنجزة')}</small><b>{snap.done}<em>/{TOTAL_MISSIONS}</em></b></div>
          <div><small>{L('Governorates discovered', 'الولايات المكتشفة')}</small><b>{snap.discovered}<em>/24</em></b></div>
          <div><small>{L('Fully completed governorates', 'الولايات المكتملة')}</small><b>{snap.fullGovs}<em>/24</em></b></div>
          <div><small>{L('Stars earned', 'النجوم المكتسبة')}</small><b>{snap.stars}<em>/{TOTAL_MISSIONS * 3}</em></b></div>
          <div><small>{L('Total rewards', 'مجموع المكافآت')}</small><b className="gold">{s.coinsEarned.toLocaleString('en-US')} {DT()}</b></div>
          <div><small>{L('Driver level', 'مستوى السائق')}</small><b>{lv.level}</b><span className="bar"><i style={{ width: `${(lv.into / lv.need) * 100}%` }} /></span></div>
          <div><small>{L('Achievements', 'الإنجازات')}</small><b>{s.achievements.length}<em>/{ACHIEVEMENTS.length}</em></b></div>
          <div><small>{L('Collected items', 'العناصر المجموعة')}</small><b>{s.collectibles.length}</b></div>
          <div><small>{L('Entrance monuments', 'نُصب المداخل')}</small><b>{snap.monuments}<em>/24</em></b></div>
          <div><small>{L('Souvenirs · photos', 'التذكارات · الصور')}</small><b>{snap.souvenirs}<em>/24</em> · {snap.photos}</b></div>
        </div>
      </div>
      <h4>{L('By category', 'حسب الفئة')}</h4>
      <div className="cats">
        {Object.entries(CATEGORIES).map(([id, c]) => (
          <div key={id} style={{ '--cat': c.color }}><span><Icon as={CAT_ICONS[id]} size={14} className="cat-ic" />{c.label}</span><b>{snap.byCat[id]}<em>/{ALL_MISSIONS.filter((m) => m.category === id).length}</em></b></div>
        ))}
      </div>
      <h4>{L('Governorates', 'الولايات')}</h4>
      <div className="govs">
        {GOVERNORATES.map((g) => {
          const d = MISSIONS_BY_GOV[g.id].filter((m) => s.progress[m.id]).length;
          return (
            <button key={g.id} className={s.discovered.includes(g.id) ? 'disc' : ''} onClick={() => { s.selectGov(g.id); s.openPanel('missions'); }}>
              <span>{g.name} <i className={isAr() ? 'en' : 'ar'}>{isAr() ? g.en : g.ar}</i></span><b>{d}/20</b>
              <span className="bar"><i style={{ width: `${(d / 20) * 100}%` }} /></span>
            </button>
          );
        })}
      </div>
      <h4>{L('Achievements', 'الإنجازات')}</h4>
      <div className="achs">
        {ACHIEVEMENTS.map((a) => (
          <div key={a.id} className={s.achievements.includes(a.id) ? 'got' : ''}>
            <span className="ac-ic"><Icon as={s.achievements.includes(a.id) ? Trophy : Lock} size={20} /></span>
            <div><b>{a.name}</b><small>{a.desc}</small></div>
          </div>
        ))}
      </div>
      <h4>{L('Photo album', 'ألبوم الصور')}</h4>
      <PhotoAlbum />
      <h4>{L('Shopping bag', 'مشترياتك')}</h4>
      <div className="tags">{Object.keys(s.purchases || {}).length ? Object.entries(s.purchases).map(([id, n]) => <span key={id}><Icon as={ShoppingBag} size={13} />{productName(id)} × {n}</span>) : <span className="muted">{L('Buy something in a souk, a supermarket or a station cafe.', 'اشترِ شيئاً من سوق أو مغازة أو مقهى محطة.')}</span>}</div>
      <h4>{L('Collection', 'المجموعة')}</h4>
      <div className="tags">
        {s.collectibles.length ? s.collectibles.map((c) => <span key={c}><Icon as={isBadge(c) ? Medal : Gem} size={13} />{collectibleName(c)}</span>) : <span className="muted">{L('Complete discovery, hidden-object, cultural and courier missions to collect postcards, artefacts and heritage badges.', 'أكمل مهام الاكتشاف والأشياء المخفيّة والثقافة والتوصيل لتجمع البطاقات البريدية والقطع الأثرية وأوسمة التراث.')}</span>}
      </div>
    </Panel>
  );
}
