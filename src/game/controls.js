import { useEffect } from 'react';
import { input, teleport, vehicle } from './vehicleState.js';
import { useGame } from '../store/useGame.js';
import { resetToRoad } from '../three/Car.jsx';
import { horn } from './audio.js';
import { L } from '../i18n/core.js';
import { toggleFoot, interact, walker } from './onfoot.js';
import { ride } from './rides.js';

const MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'brake', ShiftLeft: 'boost', ShiftRight: 'boost',
};

export function useKeyboard() {
  useEffect(() => {
    const typing = (e) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName);
    const down = (e) => {
      if (typing(e)) return;
      const k = MAP[e.code];
      const s = useGame.getState();
      if (k) {
        input[k] = 1;
        if (s.hero && (k === 'up' || k === 'down')) s.setHero(false);
        if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
        return;
      }
      if (e.repeat) return;
      switch (e.code) {
        case 'KeyF': if (!ride.active) toggleFoot(); break;
        case 'KeyE': if (walker.active) interact(); break;
        case 'KeyC': s.cycleCamera(); break;
        case 'KeyH': horn(); break;
        case 'KeyM': s.panel === 'map' ? s.closePanel() : s.openPanel('map'); break;
        case 'KeyJ': s.panel === 'missions' ? s.closePanel() : s.openPanel('missions'); break;
        case 'KeyG': s.panel === 'garage' ? s.closePanel() : s.openPanel('garage'); break;
        case 'KeyP': s.panel === 'progress' ? s.closePanel() : s.openPanel('progress'); break;
        case 'Digit1': s.setSpeedMode('eco'); s.toast(L('Drive mode', 'وضع القيادة'), L('ECO · 120 km/h', 'اقتصادي · 120 كم/س')); break;
        case 'Digit2': s.setSpeedMode('sport'); s.toast(L('Drive mode', 'وضع القيادة'), L('SPORT · 220 km/h', 'رياضي · 220 كم/س')); break;
        case 'Digit3': s.setSpeedMode('turbo'); s.toast(L('Drive mode', 'وضع القيادة'), L('TURBO · 300 km/h', 'توربو · 300 كم/س')); break;
        case 'KeyR': {
          if (vehicle.disabled || vehicle.carried) { s.toast(L('Vehicle disabled', 'السيارة معطّلة'), L('Wait for the emergency services to finish', 'انتظر حتى تنهي فرق الطوارئ عملها'), 'accident'); break; }
          const p = resetToRoad();
          if (p) teleport(p[0], p[1], vehicle.heading);
          break;
        }
        case 'Escape':
          if (s.panel) s.closePanel();
          else if (s.result) s.dismissResult();
          else if (s.hero) s.setHero(false);
          break;
        case 'Enter': if (s.hero) s.setHero(false); break;
        default:
      }
    };
    const up = (e) => { const k = MAP[e.code]; if (k) input[k] = 0; };
    const blur = () => Object.keys(input).forEach((k) => (input[k] = 0));
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
}
