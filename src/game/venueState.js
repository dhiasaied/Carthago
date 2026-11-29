// Shopping, tickets and car delivery: the logic behind the venue counters.
import { create } from 'zustand';
import { useGame } from '../store/useGame.js';
import { vehicle, teleport } from './vehicleState.js';
import { L } from '../i18n/core.js';
import { VENUES, VENUE_BY_ID, toWorld } from '../data/venues.js';
import { PLACES } from '../data/geo.js';
import { GOVERNORATES } from '../data/governorates.js';
import { walker } from './onfoot.js';

export const useVenue = create(() => ({ modal: null, basket: [], receipt: null, bargained: {} }));
export const openModal = (modal) => useVenue.setState({ modal });
export const closeModal = () => useVenue.setState({ modal: null });

const pay = (amount) => {
  const s = useGame.getState();
  if (s.coins < amount) { s.toast(L('Not enough dinars', 'لا يكفي رصيدك'), L(`You need ${amount} DT`, `تحتاج ${amount} د.ت`), 'accident'); return false; }
  useGame.setState({ coins: Math.round((s.coins - amount) * 1000) / 1000 });
  window.dispatchEvent(new CustomEvent('carthago-traffic', { detail: { kind: 'toll' } }));
  return true;
};
const keep = (id, n = 1) => { const s = useGame.getState(); useGame.setState({ purchases: { ...(s.purchases || {}), [id]: ((s.purchases || {})[id] || 0) + n } }); };
const effect = (fx) => {
  if (fx === 'repair') { vehicle.damage = Math.max(0, (vehicle.damage || 0) - 0.1); useGame.getState().toast(L('Engine oil topped up', 'تمّ تعويض زيت المحرّك'), L('Car condition +10%', 'حالة السيارة +10%'), 'unlock'); }
  if (fx === 'nitro') { vehicle.boost = 1; useGame.getState().toast(L('Energy!', 'طاقة!'), L('Nitro refilled', 'امتلأ النيترو'), 'unlock'); }
};

// ---- supermarket: basket then checkout
export function addToBasket(item) {
  const b = [...useVenue.getState().basket];
  const f = b.find((x) => x.id === item.id);
  if (f) f.qty++; else b.push({ ...item, qty: 1 });
  useVenue.setState({ basket: b });
}
export function removeFromBasket(id) {
  const b = useVenue.getState().basket.map((x) => (x.id === id ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0);
  useVenue.setState({ basket: b });
}
export const basketTotal = () => Math.round(useVenue.getState().basket.reduce((a, x) => a + x.price * x.qty, 0) * 1000) / 1000;
export function checkout(venue) {
  const basket = useVenue.getState().basket, total = basketTotal();
  if (!basket.length) return;
  if (!pay(total)) return;
  basket.forEach((x) => { keep(x.id, x.qty); if (x.fx) effect(x.fx); });
  useVenue.setState({ basket: [], receipt: { venue: venue.id, items: basket, total, at: Date.now(), no: Math.floor(Math.random() * 90000 + 10000) }, modal: { type: 'receipt', venue: venue.id } });
}
// ---- souk and cafe: pay the merchant directly (one bargain per item and visit)
export function buyDirect(item, venue, price) {
  if (!pay(price)) return false;
  keep(item.id); if (item.fx) effect(item.fx);
  useGame.getState().toast(L('Bought', 'تمّ الشراء'), `${L(item.en, item.ar)} · ${price} ${L('DT', 'د.ت')}`, 'unlock');
  return true;
}
export function bargain(key, price) {
  const b = useVenue.getState().bargained;
  if (b[key]) return b[key];
  const r = Math.random();
  const off = r < 0.15 ? 0 : r < 0.7 ? 0.1 : 0.2;
  // haggled prices are rounded like a merchant would: to 100 millimes under 10 DT, else to the dinar
  const raw = price * (1 - off), np = price < 10 ? Math.max(0.1, Math.round(raw * 10) / 10) : Math.max(1, Math.round(raw));
  useVenue.setState({ bargained: { ...b, [key]: { price: np, off } } });
  return { price: np, off };
}

// ---- tickets (louage, bus) and fares
export const payFare = (amount) => pay(amount);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const fare = (mode, d) => (mode === 'louage' ? Math.round(3 + d / 110) : mode === 'bus' ? 1 + Math.round(d / 450) : mode === 'collectif' ? 1 + Math.round(d / 320) : Math.round(2 + d / 170));
export function louageDestinations(v) {
  return VENUES.filter((o) => o.type === 'louage' && o.gov !== v.gov).map((o) => ({ venue: o, d: distance(v, o) })).sort((a, b) => a.d - b.d).slice(0, 8)
    .map(({ venue, d }) => ({ id: venue.id, gov: venue.gov, x: venue.entry.x, z: venue.entry.z, d, price: fare('louage', d), venue }));
}
export function busDestinations(v) {
  const gi = GOVERNORATES.findIndex((g) => g.id === v.gov);
  const local = PLACES[gi].filter((p, i) => i !== v.place).map((p, i) => ({ id: `${v.gov}:p${i}`, place: p, x: p.x, z: p.z, d: distance(v, p) }));
  const other = VENUES.filter((o) => o.type === 'bus' && o.gov !== v.gov).map((o) => ({ id: o.id, venue: o, x: o.entry.x, z: o.entry.z, d: distance(v, o) })).sort((a, b) => a.d - b.d).slice(0, 2);
  return [...local, ...other].slice(0, 6).map((x, i) => ({ ...x, line: 10 + ((v.x * 7 + i * 13) | 0) % 89, price: fare('bus', x.d) }));
}
export function collectifRoutes(v) {
  const gi = GOVERNORATES.findIndex((g) => g.id === v.gov);
  return PLACES[gi].filter((p, i) => i !== v.place).slice(0, 6).map((p, i) => ({ id: `${v.gov}:c${i}`, place: p, x: p.x, z: p.z, d: distance(v, p), price: fare('collectif', distance(v, p)) }));
}
export function taxiDestinations(v) {
  const gi = GOVERNORATES.findIndex((g) => g.id === v.gov);
  const places = PLACES[gi].map((p, i) => ({ id: `${v.gov}:t${i}`, place: p, x: p.x, z: p.z, d: distance(v, p) })).filter((x) => x.d > 60);
  const near = VENUES.filter((o) => o.gov === v.gov && o.id !== v.id && o.type !== 'taxi').map((o) => ({ id: o.id, venue: o, local: true, x: o.entry.x, z: o.entry.z, d: distance(v, o) }));
  return [...places, ...near].map((x) => ({ ...x, price: fare('taxi', x.d) }));
}
// stations are named by their city, stores and other venues by their sign
export const destName = (x) => (x.place ? x.place.name : x.venue ? (!x.local && ['louage', 'bus'].includes(x.venue.type) ? GOVERNORATES.find((g) => g.id === x.venue.gov).name : venueName(x.venue)) : '');
export function venueName(v) {
  const g = GOVERNORATES.find((q) => q.id === v.gov);
  if (v.type === 'store' || v.type === 'fuel') return L(v.name[0], v.name[1]);
  return `${L(v.name[0], v.name[1])} · ${g.name}`;
}
export function buyTicket(mode, from, dest) {
  if (!pay(dest.price)) return false;
  const s = useGame.getState();
  const t = { id: `${mode}:${from.id}:${dest.id}:${Date.now()}`, mode, from: from.id, to: dest.id, price: dest.price, at: Date.now(), seat: 1 + Math.floor(Math.random() * 8) };
  useGame.setState({ tickets: [...(s.tickets || []).slice(-9), t] });
  s.toast(L('Ticket bought', 'تمّ اقتناء التذكرة'), L(`Seat ${t.seat} · go to the bay`, `المقعد ${t.seat} · توجّه إلى الرصيف`), 'unlock');
  return true;
}
export const findTicket = (mode, from, destId) => (useGame.getState().tickets || []).find((t) => t.mode === mode && t.from === from && t.to === destId);
export const useTicket = (t) => useGame.setState((s) => ({ tickets: (s.tickets || []).filter((x) => x.id !== t.id) }));

// ---- have the car brought to this venue's car park (when you travelled without it)
export const deliveryFee = (v) => Math.round(8 + distance(vehicle, v) / 120);
export function deliverCar(v) {
  const fee = deliveryFee(v);
  if (!pay(fee)) return;
  const [x, z] = toWorld(v, v.w / 2 - 4, v.d / 2 - 3);
  teleport(x, z, v.h);
  useGame.getState().toast(L('Your car has been delivered', 'تمّ إحضار سيارتك'), L(`Parked at ${venueName(v)} · ${fee} DT`, `مركونة في ${venueName(v)} · ${fee} د.ت`), 'gps');
  walker.active = true;
}
export { VENUE_BY_ID };
