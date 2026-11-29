import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { GOVERNORATES } from '../data/governorates.js';
import { GOV_SHAPES, BOUNDS, polysToPath, PLACES } from '../data/geo.js';
import { ROADS } from '../data/roads.js';
import { vehicle } from '../game/vehicleState.js';
import { MONUMENT_SITES } from '../data/monumentSites.js';
import { MONUMENTS } from '../data/monuments.js';
import { isAr } from '../i18n/core.js';

export const GOV_PATHS = GOV_SHAPES.map((s) => polysToPath(s.polys));
const FULL = [BOUNDS.minX - 180, BOUNDS.minZ - 140, BOUNDS.w + 360, BOUNDS.h + 280];
const ROAD_PATH = ROADS.map((r) => 'M' + r.pts.map(([x, z]) => `${x.toFixed(0)},${z.toFixed(0)}`).join('L')).join('');

function bbox(polys) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  polys.forEach((p) => p[0].forEach(([x, z]) => { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }));
  return [a, b, c - a, d - b];
}
export const GOV_BBOX = GOV_SHAPES.map((s) => bbox(s.polys));

/**
 * Interactive SVG map of the 24 governorates.
 * props: selected, onSelect(id), fill(g) -> color, zoomTo (gov id or null), showCar, showRoads, places (gov id), onPlace(place), gps
 */
export default function TunisiaMap({ selected, onSelect, fill, zoomTo, showCar = true, showRoads = true, places, onPlace, gps, labels = true, className = '', onMonument, monumentsDone = {} }) {
  const svg = useRef();
  const vb = useRef({ x: FULL[0], y: FULL[1], w: FULL[2], h: FULL[3] });
  const car = useRef();
  const [hover, setHover] = useState(null);
  const [tip, setTip] = useState({ x: 0, y: 0 });
  const drag = useRef(null);

  const apply = () => { const v = vb.current; svg.current?.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); };

  useEffect(() => {
    let target;
    if (zoomTo) {
      const i = GOVERNORATES.findIndex((g) => g.id === zoomTo);
      const [x, y, w, h] = GOV_BBOX[i];
      const size = Math.max(w, h) * 1.6 + 260;
      target = { x: x + w / 2 - size / 2, y: y + h / 2 - size / 2, w: size, h: size };
    } else target = { x: FULL[0], y: FULL[1], w: FULL[2], h: FULL[3] };
    const tw = gsap.to(vb.current, { ...target, duration: 0.9, ease: 'power3.inOut', onUpdate: apply });
    return () => tw.kill();
  }, [zoomTo]);

  useEffect(() => {
    apply();
    let raf;
    const loop = () => {
      if (car.current) car.current.setAttribute('transform', `translate(${vehicle.x.toFixed(1)},${vehicle.z.toFixed(1)}) rotate(${(-vehicle.heading * 180) / Math.PI + 180})`);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  const toWorldPt = () => {
    const r = svg.current.getBoundingClientRect();
    const v = vb.current;
    const s = Math.max(v.w / r.width, v.h / r.height);
    return { s, r };
  };
  const onWheel = (e) => {
    const { s, r } = toWorldPt(e);
    const v = vb.current;
    const k = e.deltaY > 0 ? 1.15 : 0.87;
    const mx = v.x + v.w / 2 + (e.clientX - r.left - r.width / 2) * s;
    const my = v.y + v.h / 2 + (e.clientY - r.top - r.height / 2) * s;
    const nw = Math.min(FULL[2] * 1.4, Math.max(250, v.w * k)), nh = nw * (v.h / v.w);
    vb.current = { x: mx - (mx - v.x) * (nw / v.w), y: my - (my - v.y) * (nh / v.h), w: nw, h: nh };
    apply();
  };
  const onDown = (e) => { drag.current = { x: e.clientX, y: e.clientY, moved: 0, ...vb.current }; };
  const onMove = (e) => {
    const r = svg.current.getBoundingClientRect();
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top });
    if (!drag.current) return;
    const { s } = toWorldPt(e);
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    drag.current.moved = Math.max(drag.current.moved, Math.abs(dx) + Math.abs(dy));
    vb.current = { x: drag.current.vbx - dx * s, y: drag.current.vby - dy * s, w: drag.current.w, h: drag.current.h };
    apply();
  };
  const onDownFix = (e) => { onDown(e); drag.current.vbx = vb.current.x; drag.current.vby = vb.current.y; };
  const onUp = () => { setTimeout(() => (drag.current = null), 0); };
  const click = (id) => { if (drag.current && drag.current.moved > 6) return; onSelect?.(id); };

  const hovered = hover != null ? GOVERNORATES[hover] : null;
  const placeList = useMemo(() => (places ? PLACES[GOVERNORATES.findIndex((g) => g.id === places)] : []), [places]);

  return (
    <div className={`tmap ${className}`}>
      <svg ref={svg} preserveAspectRatio="xMidYMid meet" onWheel={onWheel} onPointerDown={onDownFix} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { setHover(null); drag.current = null; }}>
        <defs>
          <filter id="glow"><feGaussianBlur stdDeviation="14" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <pattern id="sea" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M0 60 Q30 40 60 60 T120 60" fill="none" stroke="rgba(120,180,220,0.08)" strokeWidth="6" /></pattern>
        </defs>
        <rect x={FULL[0] - 3000} y={FULL[1] - 3000} width={FULL[2] + 6000} height={FULL[3] + 6000} fill="url(#sea)" />
        {GOVERNORATES.map((g, i) => (
          <path
            key={g.id}
            d={GOV_PATHS[i]}
            className={`gov ${selected === g.id ? 'sel' : ''} ${hover === i ? 'hov' : ''}`}
            style={{ fill: fill ? fill(g, i) : undefined }}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover((h) => (h === i ? null : h))}
            onClick={() => click(g.id)}
          />
        ))}
        {showRoads && <path d={ROAD_PATH} className="roads" />}
        {selected && <path d={GOV_PATHS[GOVERNORATES.findIndex((g) => g.id === selected)]} className="gov-outline" filter="url(#glow)" />}
        {labels && GOVERNORATES.map((g, i) => {
          const [cx, cz] = GOV_SHAPES[i].centroid;
          const fs = Math.max(20, Math.min(78, Math.sqrt(GOV_SHAPES[i].area) * 0.11));
          return <text key={g.id} x={cx} y={cz} className="gov-label" style={{ fontSize: fs }}>{g.name}</text>;
        })}
        {placeList.map((p, i) => (
          <g key={i} className="place" transform={`translate(${p.x},${p.z})`} onClick={(e) => { e.stopPropagation(); onPlace?.(p); }}>
            <circle r="16" /><text y="-26">{p.name}</text>
          </g>
        ))}
        {onMonument && MONUMENT_SITES.map((m) => (
          <g key={m.gov} className={`mon-pin ${monumentsDone[m.gov] ? 'done' : ''}`} transform={`translate(${m.x},${m.z})`} onClick={(e) => { e.stopPropagation(); onMonument(m.gov); }}>
            <title>{MONUMENTS[m.gov].title}</title>
            <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" /><path className="mon-star" d="M0-11 3.2-3.4 11-3.4 4.8 1.6 7.2 9.4 0 4.8-7.2 9.4-4.8 1.6-11-3.4-3.2-3.4z" />
          </g>
        ))}
        {gps && <g transform={`translate(${gps.x},${gps.z})`} className="gps-pin"><circle r="26" /><circle r="9" className="core" /></g>}
        {gps?.route && <path d={'M' + gps.route.map(([x, z]) => `${x.toFixed(0)},${z.toFixed(0)}`).join('L')} className="gps-route" />}
        {showCar && (
          <g ref={car} className="car-marker">
            <circle r="34" className="halo" />
            <path d="M0,-30 L20,22 L0,12 L-20,22 Z" />
          </g>
        )}
      </svg>
      {hovered && (
        <div className="map-tip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <b>{hovered.name}</b><span className={isAr() ? 'en' : 'ar'}>{isAr() ? hovered.en : hovered.ar}</span><span className="reg">{hovered.region}</span>
        </div>
      )}
    </div>
  );
}
