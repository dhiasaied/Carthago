// Bilingual core: English / Arabic. The active language lives here (not in React state) so that
// plain data objects can expose language-aware getters; React re-renders through useLang.
import { create } from 'zustand';

const KEY = 'carthago-lang';
let current = (() => { try { const v = localStorage.getItem(KEY); return v === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } })();

export const useLang = create(() => ({ lang: current }));
export const getLang = () => current;
export const isAr = () => current === 'ar';

function applyDocument() {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.lang = current;
  el.dir = current === 'ar' ? 'rtl' : 'ltr';
  document.title = current === 'ar' ? 'قرطاج · جولة في تونس' : 'CARTHAGO · Drive Tunisia';
}
applyDocument();

export function setLang(lang) {
  if (lang !== 'en' && lang !== 'ar') return;
  current = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  applyDocument();
  useLang.setState({ lang });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('carthago-lang', { detail: lang }));
}

// Evaluate fn as if the given language were active (used by generators and for dual-language labels)
export function withLang(lang, fn) { const prev = current; current = lang; try { return fn(); } finally { current = prev; } }

// Inline bilingual text: L('Settings', 'الإعدادات')
export const L = (en, ar) => (current === 'ar' ? ar : en);
// Pick from an { en, ar } pair
export const pick = (o) => (o == null ? o : typeof o === 'string' ? o : current === 'ar' ? (o.ar ?? o.en) : o.en);
// Subscribe a component to language changes and return the helpers
export function useL() { useLang((s) => s.lang); return L; }

// Define a language-aware property on a data object.
export function bi(target, field, en, ar) {
  Object.defineProperty(target, field, { get: () => (current === 'ar' && ar != null ? ar : en), enumerable: true, configurable: true });
}

// Localised number with unit: Arabic keeps Western digits (as used in Tunisia)
export const DT = () => L('DT', 'د.ت');
export const KM = () => L('km', 'كم');
export const M = () => L('m', 'م');
export const SEC = () => L('s', 'ث');
export const KMH = () => L('km/h', 'كم/س');
export const fmtDate = (d) => d.toLocaleDateString(current === 'ar' ? 'ar-TN-u-nu-latn' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
