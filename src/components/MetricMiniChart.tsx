import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import './metric-mini-chart.css';

export type MetricChartPoint = { label: string; value: number };
type Props = { points: MetricChartPoint[]; variant: 'histogram' | 'pills' | 'curve'; label: string; unit: string; color: string };

/** Compact chart with a single keyboard stop and a shared pointer/keyboard readout. */
export function MetricMiniChart({ points, variant, label, unit, color }: Props) {
  const id = useId().replaceAll(':', '');
  const [hovered, setHovered] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  if (!points.length) return <span className="metric-chart-empty">No measurements</span>;
  const index = Math.max(0, Math.min(points.length - 1, hovered ?? pinned ?? points.length - 1));
  const active = points[index];
  const showing = hovered !== null || pinned !== null || focused;
  const minimum = Math.min(...points.map(point => point.value));
  const maximum = Math.max(...points.map(point => point.value));
  const range = Math.max(1, maximum - minimum);
  const coords = points.map((point, i) => [4 + i / Math.max(1, points.length - 1) * 212, 35 - (point.value - minimum) / range * 29]);
  const line = `M0,40 ${coords.map(([x, y]) => `L${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}`;
  const area = `${line}L216,40L0,40Z`;
  const xPercent = variant === 'curve' ? coords[index][0] / 220 * 100 : (index + .5) / points.length * 100;
  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(points.length - 1, Math.floor((event.clientX - rect.left) / Math.max(rect.width, 1) * points.length)));
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : Math.max(0, Math.min(points.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
      setHovered(null); setPinned(next);
    } else if (event.key === 'Escape') { event.preventDefault(); setPinned(null); setHovered(null); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setPinned(pinned === index ? null : index); }
  };
  return <div className={`metric-mini-chart metric-mini-${variant}${showing ? ' is-exploring' : ''}`} role="slider" tabIndex={0}
    aria-label={`${label}. Sample data. Use arrow keys to explore; Enter to pin; Escape to clear.`}
    aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={index} aria-valuetext={`${active.label}: ${active.value.toLocaleString()} ${unit}`}
    onPointerMove={event => setHovered(pointAt(event))} onPointerLeave={() => setHovered(null)}
    onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setHovered(null); }} onKeyDown={keyDown}
    onClick={event => { event.stopPropagation(); setPinned(pinned === index ? null : index); }}
    onPointerDown={event => { setHovered(pointAt(event)); event.stopPropagation(); }}>
    {showing && <div role="tooltip" className="metric-chart-tooltip" style={{ left: `clamp(64px, ${xPercent}%, calc(100% - 64px))` }}>
      <span>{active.label}{pinned !== null ? ' · Pinned' : ''}</span><strong>{active.value.toLocaleString()} <small>{unit}</small></strong>
    </div>}
    <div className="metric-chart-plot" aria-hidden="true">
      {variant === 'curve' ? <svg viewBox="0 0 220 40" preserveAspectRatio="none"><defs><linearGradient id={`metric-fill-${id}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".24"/><stop offset="1" stopColor={color} stopOpacity=".015"/></linearGradient></defs><path d={area} fill={`url(#metric-fill-${id})`}/><path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>{showing && <circle cx={coords[index][0]} cy={coords[index][1]} r="3" fill={color} stroke="#fff" strokeWidth="1.3"/>}</svg>
      : <div className={variant === 'histogram' ? 'overview-vis-histogram' : 'overview-vis-pills'} style={{ gridTemplateColumns: `repeat(${points.length},minmax(0,1fr))` }}>{points.map((point, i) => <span key={point.label} className={`${variant === 'histogram' ? 'overview-vis-bar' : 'overview-vis-pill'}${i === index && showing ? ' is-active' : ''}${i === points.length - 1 && variant === 'histogram' ? ' is-latest' : ''}`} style={variant === 'histogram' ? { height: `${Math.max(8, point.value / Math.max(maximum, 1) * 100)}%` } : label==="Service health" ? { height: Math.max(35, 100 - (100-point.value)*26)+"%" } : undefined}/>)}</div>}
      {showing && <span className="metric-chart-crosshair" style={{ left: `${xPercent}%` }}/>} 
    </div>
  </div>;
}
