// CARTHAGO icon system: Lucide (lucide-react) everywhere, plus a few custom Tunisian SVG icons drawn in
// the exact same style (24×24 grid, round caps/joins, currentColor stroke) so the set reads as one family.
import {
  Car, Map as MapIcon, Flag, Warehouse, Trophy, Settings, Menu, X, Coins, Award, ListChecks,
  Landmark, Compass, Timer, Package, Search, Gauge, BookOpen, ShieldCheck, Ambulance, Truck, Wrench, CarFront,
  Info, MapPin, Navigation, Sparkles, Siren, Grape, Citrus, Fish, Wheat, Trees, Soup, CookingPot, Droplets,
  TreePalm, Hand, CakeSlice, Flower2, Star,
} from 'lucide-react';

const STROKE = 1.75;

// Generic wrapper: consistent stroke, size, alignment and accessibility for every icon in the UI.
export function Icon({ as: C, size = 18, className = '', title, ...rest }) {
  return <C size={size} strokeWidth={STROKE} absoluteStrokeWidth={false} className={`ico ${className}`} aria-hidden={title ? undefined : true} aria-label={title} {...rest} />;
}

// ---- custom Tunisian icons (same visual grammar as Lucide)
function make(name, children) {
  const C = ({ size = 18, strokeWidth = STROKE, className = '', absoluteStrokeWidth, ...rest }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`lucide ${className}`} {...rest}>
      {children}
    </svg>
  );
  C.displayName = name;
  return C;
}
// red felt chechia with its silk tassel
export const Chechia = make('Chechia', <><path d="M6 19h12" /><path d="M6.5 19 7.6 8.6A1.8 1.8 0 0 1 9.4 7h5.2a1.8 1.8 0 0 1 1.8 1.6L17.5 19" /><path d="M10 7c0-1.2.9-2 2-2s2 .8 2 2" /><path d="M12 5c1.6.2 3 1.4 3.4 3.4" /><path d="M15.4 8.4v3.4" /></>);
// square Hafsid minaret with lantern and finial
export const Minaret = make('Minaret', <><path d="M8 21V9h8v12" /><path d="M7 9h10" /><path d="M10 9V6h4v3" /><path d="m10 6 2-2 2 2" /><path d="M12 4V2.5" /><path d="M10.5 21v-3a1.5 1.5 0 0 1 3 0v3" /><path d="M10 12.5h4" /></>);
// arched, studded Tunisian door
export const TunisianDoor = make('TunisianDoor', <><path d="M5 21V10a7 7 0 0 1 14 0v11" /><path d="M3 21h18" /><path d="M8 21v-9a4 4 0 0 1 8 0v9" /><circle cx="10" cy="15" r=".6" /><circle cx="14" cy="15" r=".6" /><circle cx="12" cy="11.2" r=".6" /></>);
// diamond-shaped makroudh with its stamped lattice
export const Makroudh = make('Makroudh', <><path d="M12 3 21 12l-9 9-9-9z" /><path d="m7.5 12 4.5-4.5 4.5 4.5L12 16.5z" /><path d="M12 7.5v9" /></>);
// ring of kaak
export const Kaak = make('Kaak', <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /><path d="M6.6 6.6 9.4 9.4" /><path d="m14.6 14.6 2.8 2.8" /><path d="M17.4 6.6 14.6 9.4" /><path d="m9.4 14.6-2.8 2.8" /></>);
// woven kilim with a central diamond (Gafsa)
export const Carpet = make('Carpet', <><rect x="5" y="3" width="14" height="16" rx="1" /><path d="m12 6.5 3.5 4.5-3.5 4.5L8.5 11z" /><path d="M5 6h14" /><path d="M5 16h14" /><path d="M7 19v2" /><path d="M10 19v2" /><path d="M14 19v2" /><path d="M17 19v2" /></>);
// pomegranate with its crown
export const Pomegranate = make('Pomegranate', <><path d="M12 6.5a7 7 0 1 0 .01 0z" /><path d="m9.5 6.8.7-3 1.8 1.4 1.8-1.4.7 3" /><circle cx="10" cy="13" r="1" /><circle cx="14" cy="13.5" r="1" /><circle cx="12" cy="16.5" r="1" /></>);
// Guellala / harissa / oil jar
export const Jar = make('Jar', <><path d="M9 3h6" /><path d="M10 3v2.5C7 7 5.5 9.6 5.5 13c0 4.1 2.9 8 6.5 8s6.5-3.9 6.5-8c0-3.4-1.5-6-4.5-7.5V3" /><path d="M6.3 11h11.4" /><path d="m8 15 2 2 2-2 2 2 2-2" /></>);
// harissa jar with a chili pepper
export const Harissa = make('Harissa', <><path d="M5 9h9" /><path d="M6 9v8a3.5 3.5 0 0 0 7 0V9" /><path d="M6 13h7" /><path d="M16 4c2.6.6 4 2.6 4 5.3 0 3.8-2.4 7.2-5 8.7" /><path d="M16 4c-.3-.9-.1-1.6.6-2" /></>);
// alfa basket (couffin)
export const Basket = make('Basket', <><path d="M4 10h16l-1.6 9.2A2 2 0 0 1 16.4 21H7.6a2 2 0 0 1-2-1.8z" /><path d="M8 10a4 4 0 0 1 8 0" /><path d="M5 14h14" /><path d="M5.6 17.5h12.8" /><path d="m9 10 .8 11" /><path d="m15 10-.8 11" /></>);
// silk embroidery frame with a rosette
export const Embroidery = make('Embroidery', <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="6.5" /><path d="M12 8.5v7" /><path d="M8.5 12h7" /><path d="m9.5 9.5 5 5" /><path d="m14.5 9.5-5 5" /><path d="M19.5 4.5 22 2" /></>);
// olive oil: drop with olive leaf
export const OliveOil = make('OliveOil', <><path d="M12 21a5 5 0 0 0 5-5c0-3-5-9-5-9s-5 6-5 9a5 5 0 0 0 5 5z" /><path d="M14.5 6.5c1.5-2.3 4-3 6.5-2.5-.4 2.5-2.6 4-5 4" /><path d="M10 16.5a2 2 0 0 0 2 2" /></>);
// date palm with hanging clusters
export const DatePalm = make('DatePalm', <><path d="M12 22V9" /><path d="M12 9c-1.5-3-4.5-4-8-3" /><path d="M12 9c1.5-3 4.5-4 8-3" /><path d="M12 9c-2-1-5.5-.3-7 2" /><path d="M12 9c2-1 5.5-.3 7 2" /><path d="M10 11.5v2" /><path d="M14 11.5v2" /><circle cx="10" cy="14.5" r=".8" /><circle cx="14" cy="14.5" r=".8" /></>);
// Tunisian crescent and star
export const Crescent = make('Crescent', <><path d="M14.8 4.4a8 8 0 1 0 0 15.2A6.6 6.6 0 1 1 14.8 4.4z" /><path d="m17 9.2.8 2 2.2.1-1.7 1.3.6 2.1-1.9-1.2-1.8 1.2.6-2.1-1.7-1.3 2.2-.1z" /></>);

// ---- semantic maps
export const NAV_ICONS = { drive: Car, map: MapIcon, missions: Flag, garage: Warehouse, progress: Trophy, settings: Settings };
export const CAT_ICONS = { discovery: Landmark, exploration: Compass, race: Flag, trial: Timer, delivery: Package, hidden: Search, challenge: Gauge, cultural: BookOpen };
export const UNIT_ICONS = { police: ShieldCheck, ambulance: Ambulance, tow: Truck, service: Wrench, civil: CarFront };
export const TOAST_ICONS = { info: Info, discover: MapPin, gps: Navigation, unlock: Sparkles, achievement: Trophy, cp: Flag, accident: Siren };
export const SPECIALTY_ICONS = {
  tunis: Chechia, ariana: Grape, benarous: Harissa, manouba: Soup, nabeul: Citrus, bizerte: Fish, beja: Wheat, jendouba: Trees,
  kef: Kaak, siliana: OliveOil, sousse: CookingPot, monastir: Fish, mahdia: Embroidery, kairouan: Makroudh, kasserine: Basket,
  sidibouzid: Pomegranate, sfax: Droplets, gafsa: Carpet, tozeur: DatePalm, kebili: TreePalm, gabes: Hand, medenine: Jar,
  tataouine: CakeSlice, zaghouan: Flower2,
};

// rating stars (filled vs outlined) — vector, never text glyphs
export function Stars({ n, max = 3, size = 14, className = '' }) {
  return (
    <span className={`stars ${className}`} aria-label={`${n} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => <Star key={i} size={size} strokeWidth={STROKE} className={`ico ${i < n ? 'on' : ''}`} fill={i < n ? 'currentColor' : 'none'} />)}
    </span>
  );
}

export { Menu, X, Coins, Award, ListChecks, Star };
