import { L } from '../i18n/core.js';
// CARTHAGO emblem: an eight-pointed khatam star (Tunisian zellige motif) framing the crescent and star.
export function Emblem({ size = 44 }) {
  const sq = 'M-30,-30 L30,-30 L30,30 L-30,30 Z';
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" className="emblem">
      <defs>
        <linearGradient id="gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f6dc93" />
          <stop offset="0.5" stopColor="#c99a3e" />
          <stop offset="1" stopColor="#f1d187" />
        </linearGradient>
      </defs>
      <path d={sq} fill="#e70013" stroke="url(#gold)" strokeWidth="3.5" />
      <path d={sq} fill="#e70013" stroke="url(#gold)" strokeWidth="3.5" transform="rotate(45)" />
      <circle r="21" fill="#fff" />
      <circle r="15.8" fill="#e70013" />
      <circle r="12.6" cx="4" fill="#fff" />
      <path
        fill="#e70013"
        d={Array.from({ length: 10 }, (_, i) => {
          const a = Math.PI + (i * Math.PI) / 5, r = i % 2 ? 3.8 : 9.4;
          return `${i ? 'L' : 'M'}${(5 + Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
        }).join('') + 'Z'}
      />
    </svg>
  );
}

export default function Logo({ compact }) {
  return (
    <div className="logo">
      <Emblem size={compact ? 34 : 42} />
      <div className="logo-text">
        <span className="logo-word">{L('CARTHAGO', 'قرطاج')}</span>
        {!compact && <span className="logo-sub">{L(<><span className="ar">قرطاج</span> · Drive Tunisia</>, <>CARTHAGO · جولة في تونس</>)}</span>}
      </div>
    </div>
  );
}
