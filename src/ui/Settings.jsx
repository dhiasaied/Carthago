import { useState } from 'react';
import Panel from './Panel.jsx';
import { useGame } from '../store/useGame.js';
import { L, useLang, setLang } from '../i18n/core.js';

function Seg({ value, options, onChange }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export default function Settings() {
  const st = useGame((s) => s.settings);
  const set = useGame((s) => s.setSetting);
  const reset = useGame((s) => s.resetProgress);
  const toast = useGame((s) => s.toast);
  const lang = useLang((s) => s.lang);
  const [confirm, setConfirm] = useState(false);
  return (
    <Panel title={L('Settings', 'الإعدادات')} kicker={L('Language · camera · graphics · controls', 'اللغة · الكاميرا · الرسوميات · التحكّم')} side className="settings">
      <div className="stagger">
        <h4>{L('Language', 'اللغة')}</h4>
        <Seg value={lang} onChange={setLang} options={[['en', 'English'], ['ar', 'العربية']]} />
        <h4>{L('Camera', 'الكاميرا')}</h4>
        <Seg value={st.camera} onChange={(v) => set('camera', v)} options={[['chase', L('Chase', 'مطاردة')], ['far', L('Far', 'بعيدة')], ['hood', L('Hood', 'غطاء المحرّك')], ['top', L('Top-down', 'من الأعلى')], ['cinematic', L('Cinematic', 'سينمائية')]]} />
        <h4>{L('Time of day', 'وقت اليوم')}</h4>
        <Seg value={st.timeOfDay} onChange={(v) => set('timeOfDay', v)} options={[['dawn', L('Dawn', 'الفجر')], ['day', L('Midday', 'الظهيرة')], ['golden', L('Golden hour', 'الساعة الذهبية')], ['night', L('Night', 'الليل')]]} />
        <h4>{L('Weather', 'الطقس')}</h4>
        <Seg value={st.weather} onChange={(v) => set('weather', v)} options={[['clear', L('Clear', 'صحو')], ['haze', L('Sea haze', 'ضباب بحري')], ['sirocco', L('Sirocco dust', 'غبار الشهيلي')]]} />
        <h4>{L('Sound', 'الصوت')}</h4>
        <label className="toggle"><input type="checkbox" checked={st.sound} onChange={(e) => set('sound', e.target.checked)} /><span />{L('Engine, traffic, sea, souk and desert ambience', 'المحرّك وحركة المرور والبحر والسوق وأجواء الصحراء')}</label>
        <input className="range" type="range" min="0" max="1" step="0.05" value={st.volume} onChange={(e) => set('volume', Number(e.target.value))} aria-label={L('Volume', 'مستوى الصوت')} />
        <h4>{L('Traffic rules & police', 'قانون الطرقات والشرطة')}</h4>
        <label className="toggle"><input type="checkbox" checked={st.trafficRules} onChange={(e) => set('trafficRules', e.target.checked)} /><span />{L('Enforce signals, speed cameras, one-way autoroutes and police checkpoints', 'تطبيق الإشارات والرادارات واتّجاه الطرق السيّارة ونقاط التفتيش')}</label>
        <h4>{L('Accidents & emergency services', 'الحوادث وخدمات الطوارئ')}</h4>
        <label className="toggle"><input type="checkbox" checked={st.accidents} onChange={(e) => set('accidents', e.target.checked)} /><span />{L('Realistic crashes: police, SAMU ambulance and recovery truck respond', 'حوادث واقعية: تتدخّل الشرطة وإسعاف SAMU وشاحنة الجرّ')}</label>
        <h4>{L('Graphics quality', 'جودة الرسوميات')}</h4>
        <Seg value={st.quality} onChange={(v) => set('quality', v)} options={[['low', L('Performance', 'الأداء')], ['medium', L('Balanced', 'متوازنة')], ['high', L('Ultra', 'فائقة')]]} />
        <h4>{L('Speed units', 'وحدة السرعة')}</h4>
        <Seg value={st.units} onChange={(v) => set('units', v)} options={[['kmh', L('km/h', 'كم/س')], ['mph', L('mph', 'ميل/س')]]} />
        <h4>{L('Touch controls', 'التحكّم باللمس')}</h4>
        <Seg value={st.touch} onChange={(v) => set('touch', v)} options={[['auto', L('Auto', 'تلقائي')], ['on', L('Always', 'دائماً')], ['off', L('Off', 'معطّل')]]} />
        <h4>{L('Display', 'العرض')}</h4>
        <label className="toggle"><input type="checkbox" checked={st.labels} onChange={(e) => set('labels', e.target.checked)} /><span />{L('Landmark labels in 3D', 'أسماء المعالم في المشهد ثلاثي الأبعاد')}</label>
        <label className="toggle"><input type="checkbox" checked={st.minimap} onChange={(e) => set('minimap', e.target.checked)} /><span />{L('Minimap', 'الخريطة المصغّرة')}</label>
        <h4>{L('Keyboard', 'لوحة المفاتيح')}</h4>
        <div className="keys">
          <span><kbd>W A S D</kbd> / {L('arrows', 'الأسهم')}</span><em>{L('Drive & steer', 'القيادة والتوجيه')}</em>
          <span><kbd>Shift</kbd></span><em>{L('Nitro boost', 'دفعة النيترو')}</em>
          <span><kbd>Space</kbd></span><em>{L('Handbrake / drift', 'فرامل اليد / الانزلاق')}</em>
          <span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></span><em>{L('Eco · Sport · Turbo', 'اقتصادي · رياضي · توربو')}</em>
          <span><kbd>C</kbd></span><em>{L('Cycle camera', 'تبديل الكاميرا')}</em>
          <span><kbd>H</kbd></span><em>{L('Horn', 'المنبّه')}</em>
          <span><kbd>M</kbd> <kbd>J</kbd> <kbd>G</kbd> <kbd>P</kbd></span><em>{L('Map · Missions · Garage · Progress', 'الخريطة · المهام · المرآب · التقدّم')}</em>
          <span><kbd>R</kbd></span><em>{L('Reset to nearest road', 'العودة إلى أقرب طريق')}</em>
          <span><kbd>E</kbd></span><em>{L('Pay toll', 'دفع معلوم الطريق')}</em>
          <span><kbd>Esc</kbd></span><em>{L('Close panel', 'إغلاق اللوحة')}</em>
        </div>
        <h4>{L('Save data', 'حفظ البيانات')}</h4>
        <p className="muted">{L('Progress is saved automatically in this browser.', 'يُحفظ تقدّمك تلقائياً في هذا المتصفّح.')}</p>
        {!confirm ? (
          <button className="btn danger" onClick={() => setConfirm(true)}>{L('Reset all progress…', 'إعادة ضبط كلّ التقدّم…')}</button>
        ) : (
          <div className="btn-row">
            <button className="btn danger" onClick={() => { reset(); setConfirm(false); toast(L('Progress reset', 'تمّت إعادة الضبط'), L('A fresh journey begins', 'رحلة جديدة تبدأ')); }}>{L('Yes, erase everything', 'نعم، امسح كلّ شيء')}</button>
            <button className="btn ghost" onClick={() => setConfirm(false)}>{L('Cancel', 'إلغاء')}</button>
          </div>
        )}
      </div>
    </Panel>
  );
}
