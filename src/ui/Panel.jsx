import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGame } from '../store/useGame.js';
import { Icon } from './icons.jsx';
import { X } from 'lucide-react';
import { L, isAr } from '../i18n/core.js';

export default function Panel({ title, kicker, children, className = '', side = false, actions }) {
  const ref = useRef();
  const close = useGame((s) => s.closePanel);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(ref.current, { opacity: 0, y: side ? 0 : 24, x: side ? (isAr() ? -40 : 40) : 0 }, { opacity: 1, y: 0, x: 0, duration: 0.45, ease: 'power3.out' });
      gsap.fromTo('.stagger > *', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.025, ease: 'power2.out', delay: 0.08 });
    }, ref);
    return () => ctx.revert();
  }, []);
  return (
    <section className={`panel ${side ? 'panel-side' : ''} ${className}`} ref={ref} role="dialog" aria-label={title}>
      <header className="panel-head">
        <div>
          {kicker && <div className="kicker">{kicker}</div>}
          <h2>{title}</h2>
        </div>
        <div className="panel-actions">
          {actions}
          <button className="x" onClick={close} aria-label={L('Close', 'إغلاق')}><Icon as={X} size={18} /></button>
        </div>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}
