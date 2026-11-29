import { useEffect, useState } from 'react';
import { input } from '../game/vehicleState.js';
import { useGame } from '../store/useGame.js';
import { Icon } from './icons.jsx';
import { ChevronLeft, ChevronRight, Zap, RotateCcw, Octagon, ChevronsUp } from 'lucide-react';
import { L } from '../i18n/core.js';

function Pad({ k, label, icon, className }) {
  const on = (e) => { e.preventDefault(); input[k] = 1; e.currentTarget.classList.add('down'); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  const off = (e) => { input[k] = 0; e.currentTarget.classList.remove('down'); };
  return <button className={`pad ${className || ''}`} onPointerDown={on} onPointerUp={off} onPointerCancel={off} onPointerLeave={off} onContextMenu={(e) => e.preventDefault()} aria-label={label}>{icon && <Icon as={icon} size={className === 'small' ? 20 : 26} />}{className !== undefined && label && <span>{label}</span>}</button>;
}

export default function TouchControls() {
  const pref = useGame((s) => s.settings.touch);
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setTouch(mq.matches || 'ontouchstart' in window);
  }, []);
  const show = pref === 'on' || (pref === 'auto' && touch);
  useEffect(() => () => Object.keys(input).forEach((k) => (input[k] = 0)), []);
  if (!show) return null;
  return (
    <div className="touch">
      <div className="touch-l">
        <Pad k="left" label={L('Steer left', 'يسار')} icon={ChevronLeft} />
        <Pad k="right" label={L('Steer right', 'يمين')} icon={ChevronRight} />
      </div>
      <div className="touch-r">
        <Pad k="boost" label={L('Nitro', 'نيترو')} icon={Zap} className="small" />
        <Pad k="brake" label={L('Drift', 'انزلاق')} icon={RotateCcw} className="small" />
        <Pad k="down" label={L('Brake', 'فرامل')} icon={Octagon} className="brake" />
        <Pad k="up" label={L('Gas', 'وقود')} icon={ChevronsUp} className="gas" />
      </div>
    </div>
  );
}
