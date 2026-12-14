import { useId, useState } from 'react';

export type VolumePoint = { time: number; count: number; previousCount?: number };

const number = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact' });
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

export function VolumeChart({ points, unit, ceiling }: { points: VolumePoint[]; unit: string; ceiling: number }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const last = points.length - 1;
  if (last < 1) return null;
  const index = Math.min(hover ?? Math.round(last * .68), last);
  const selected = points[index];
  const x = (i: number) => 600 * i / last;
  const y = (i: number) => 100 * (1 - points[i].count / ceiling);
  // Horizontal tangents at peaks and troughs keep the curve inside its bucket values.
  const tangent = (i: number) => {
    if (i === 0) return y(1) - y(0);
    if (i === last) return y(last) - y(last - 1);
    const before = y(i) - y(i - 1);
    const after = y(i + 1) - y(i);
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  };
  const handle = 600 / last / 3;
  let line = `M0 ${y(0)}`;
  for (let i = 1; i <= last; i++) {
    line += ` C${x(i-1)+handle} ${y(i-1)+tangent(i-1)/3} ${x(i)-handle} ${y(i)-tangent(i)/3} ${x(i)} ${y(i)}`;
  }
  const showHour = points[1].time - points[0].time < 86400000;
  const sameDay = day.format(points[0].time) === day.format(points[last].time);
  const label = showHour ? `${day.format(selected.time)}, ${hour.format(selected.time)}` : fullDate.format(selected.time);
  const change = selected.previousCount ? (selected.count / selected.previousCount - 1) * 100 : undefined;
  const ticks = showHour ? [0, .24, .49, .74, 1] : [0, .16, .33, .5, .68, .85, 1];
  return (
    <div className="volume-chart">
      <div className="volume-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map(f => <span key={f}>{compact.format(ceiling * f)}</span>)}</div>
      <div className="volume-plot" role="slider" tabIndex={0} aria-label={`Inspect ${unit} over time`} aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={index + 1} aria-valuetext={`${label}, ${number.format(selected.count)} ${unit}`}
        onPointerMove={event => {
          const box = event.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(last, Math.round((event.clientX - box.left) / box.width * last))));
        }}
        onPointerLeave={() => setHover(null)}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            setHover(Math.max(0, Math.min(last, index + (event.key === 'ArrowLeft' ? -1 : 1))));
          }
        }}>
        <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#95b877" stopOpacity=".52"/><stop offset="1" stopColor="#c9dcb8" stopOpacity=".06"/></linearGradient></defs>
          {[0,25,50,75,100].map(h => <path key={h} d={`M0 ${h}H600`} stroke="#e5e7df" strokeWidth=".65" vectorEffect="non-scaling-stroke"/>)}
          <path d={`${line} V100 H0 Z`} fill={`url(#${id})`}/>
          <path d={line} fill="none" stroke="#527c41" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        </svg>
        <div className="volume-crosshair" style={{ left: `${x(index) / 6}%` }}>
          <i style={{ top: `${y(index)}%` }} />
        </div>
        <div className={'volume-tip' + (index < last * .18 ? ' tip-start' : index > last * .82 ? ' tip-end' : '')}
          style={{left: `${x(index) / 6}%`, bottom: `calc(${100-y(index)}% + 8px)`}}>
          <span>{label}</span><strong>{number.format(selected.count)} {unit}</strong>
          {change !== undefined && <small>{change > 0 ? '+' : ''}{change.toFixed(1)}% vs. previous period</small>}
        </div>
      </div>
      <div className="volume-dates" aria-hidden="true">{ticks.map(f => {
        const i = Math.round(last*f);
        return <span key={f} style={{ left: `${i / last * 100}%` }}>{(sameDay ? hour : day).format(points[i].time)}</span>;
      })}</div>
    </div>
  );
}
