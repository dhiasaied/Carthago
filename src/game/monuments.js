// Monument interaction: proximity, cinematic fly-around (GSAP), inspect orbit, photographs, souvenirs.
import { create } from 'zustand';
import gsap from 'gsap';
import { MONUMENT_SITES, SITE_BY_GOV } from '../data/monumentSites.js';
import { MONUMENTS } from '../data/monuments.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { vehicle, input } from './vehicleState.js';
import { useGame } from '../store/useGame.js';
import { em } from './emergency.js';
import { withLang, L } from '../i18n/core.js';

export const mon = { cam: null, inspect: null, armed: {}, dist: Infinity, nearest: null, three: null, tl: null };
export const useMon = create(() => ({ near: null, cinematic: null, inspect: false, hidden: null, flash: 0, lastPhoto: null }));

const PHOTO_KEY = 'carthago-photos';
export function loadPhotos() {
  try { return JSON.parse(localStorage.getItem(PHOTO_KEY) || '[]'); } catch { return []; }
}

export function tickMonuments(dt) {
  let best = null, bd = Infinity;
  for (const s of MONUMENT_SITES) { const d = Math.hypot(s.x - vehicle.x, s.z - vehicle.z); if (d < bd) { bd = d; best = s; } }
  mon.dist = bd; mon.nearest = best;
  for (const s of MONUMENT_SITES) if (mon.armed[s.gov] === false && Math.hypot(s.x - vehicle.x, s.z - vehicle.z) > 260) mon.armed[s.gov] = true;
  const near = bd < 95 ? best.gov : null;
  const ui = useMon.getState();
  if (near !== ui.near) useMon.setState({ near, hidden: null });
  if (!near) { if (mon.inspect) stopInspect(); return; }
  const st = useGame.getState();
  const prog = st.monuments[near] || {};
  if (bd < 45 && !prog.reached) st.monumentStep(near, 'reached');
  const sv = best.souvenir;
  if (!prog.souvenir && Math.hypot(sv.x - vehicle.x, sv.z - vehicle.z) < 7.5) st.monumentStep(near, 'souvenir');
  // first approach: cinematic presentation (never during missions, emergencies or menus)
  const busy = st.active || st.hero || st.panel || vehicle.disabled || em.incidents.some((i) => i.player && i.status === 'active');
  if (bd < 75 && mon.armed[near] !== false && !mon.cam && !busy) { mon.armed[near] = false; startCinematic(near); }
  // inspect orbit controls: steer to rotate, throttle / brake to zoom
  if (mon.inspect) {
    mon.inspect.ang += (input.left - input.right) * dt * 1.1;
    mon.inspect.rad = Math.max(12, Math.min(48, mon.inspect.rad + (input.down - input.up) * dt * 14));
  }
}

export function startCinematic(gov) {
  const s = SITE_BY_GOV[gov];
  if (!s) return;
  mon.tl?.kill();
  stopInspect();
  const c = { gov, ang: s.h + 1.1, rad: 46, hei: 4, look: 6 };
  mon.cam = c;
  useMon.setState({ cinematic: gov, hidden: null });
  // three shots: low wide reveal from the road -> rising orbit -> high three-quarter close-up
  mon.tl = gsap.timeline({ onComplete: endCinematic })
    .to(c, { ang: s.h + 0.15, rad: 24, hei: 5.5, look: 8, duration: 3.4, ease: 'power2.inOut' })
    .to(c, { ang: s.h - 1.7, rad: 19, hei: 13, look: 9, duration: 3.6, ease: 'sine.inOut' })
    .to(c, { ang: s.h - 3.4, rad: 30, hei: 8, look: 7, duration: 3.4, ease: 'power2.inOut' });
}
export function endCinematic() {
  mon.tl?.kill(); mon.tl = null; mon.cam = null;
  useMon.setState({ cinematic: null });
}
export function startInspect(gov) {
  const s = SITE_BY_GOV[gov];
  endCinematic();
  mon.inspect = { gov, ang: s.h, rad: 24, hei: 8 };
  useMon.setState({ inspect: true });
}
export function stopInspect() {
  if (!mon.inspect) return;
  mon.inspect = null;
  useMon.setState({ inspect: false });
}

// ---- photographs: rendered straight from the 3D canvas, framed with a caption
export function takePhoto(gov) {
  const st = useGame.getState();
  const s = SITE_BY_GOV[gov];
  if (!mon.three || !s) return null;
  if (Math.hypot(s.x - vehicle.x, s.z - vehicle.z) > 95 || vehicle.kmh > 12) {
    st.toast(L('Stop near the monument', 'توقّف قرب النُّصب'), L('Slow down and stop close to the statue to take a photo', 'خفّف السرعة وتوقّف قرب التمثال لالتقاط صورة'), 'gps');
    return null;
  }
  const { gl, scene, camera } = mon.three;
  gl.render(scene, camera);
  const src = gl.domElement;
  const W = 960, H = 540;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const sw = src.width, sh = src.height, k = Math.max(W / sw, H / sh);
  x.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
  const m = MONUMENTS[gov], g = GOV_BY_ID[gov];
  const grad = x.createLinearGradient(0, H - 110, 0, H); grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,0.75)');
  x.fillStyle = grad; x.fillRect(0, H - 110, W, 110);
  x.strokeStyle = '#d9b45a'; x.lineWidth = 6; x.strokeRect(12, 12, W - 24, H - 24);
  x.fillStyle = '#fff'; x.font = "700 30px Cinzel, serif"; x.fillText(withLang('en', () => m.title), 34, H - 52);
  x.font = "500 20px Manrope, sans-serif"; x.fillStyle = '#f3d98f';
  x.fillText(`${g.en} · ${new Date().toLocaleDateString('en-GB')}`, 34, H - 24);
  x.textAlign = 'right'; x.font = "700 26px 'Noto Kufi Arabic', sans-serif"; x.fillText(`${m.ar} · ${g.ar}`, W - 34, H - 52);
  x.font = "800 18px Manrope, sans-serif"; x.fillStyle = '#fff'; x.fillText('CARTHAGO', W - 34, H - 24);
  const url = c.toDataURL('image/jpeg', 0.82);
  const photos = loadPhotos();
  photos.unshift({ gov, title: m.title, url, at: Date.now() });
  try { localStorage.setItem(PHOTO_KEY, JSON.stringify(photos.slice(0, 30))); } catch { /* storage full: keep in memory only */ }
  st.monumentStep(gov, 'photo');
  st.notePhoto();
  useMon.setState({ flash: Date.now(), lastPhoto: url });
  return url;
}

export function monumentSite(gov) { return SITE_BY_GOV[gov]; }
