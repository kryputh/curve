import { useState } from 'react';
import { GlassDatePicker, rangeDays, rangeLabel } from './ui/glass-date-picker';
import { useAnalyticsPreference } from './useAnalyticsPreference';
import './analytics-finish.css';
import { ArrowUpRight } from 'lucide-react';
import type { MainNavView } from './Sidebar';

const profile = [18,21,20,24,26,27,25,23,20,22,19,18,21,26,30,28,27,25,22,20,21,24,28,32,30,27,25,23,26,28];
const integer = new Intl.NumberFormat('en-US');


export function OverviewActivityPanel({ onNavigate }: { onNavigate: (view: MainNavView) => void }) {
  const [metric, setMetric] = useAnalyticsPreference<'Web' | 'API'>('overview-metric', 'Web');
  const [storedRange, setStoredRange] = useAnalyticsPreference('overview-range', { from: '2025-10-15T00:00:00.000Z', to: '2025-11-13T00:00:00.000Z' });
  const range = { from: new Date(storedRange.from), to: new Date(storedRange.to) };
  const days = Math.max(1, rangeDays(range));
  const date = (index: number) => new Date(Date.UTC(range.from.getFullYear(), range.from.getMonth(), range.from.getDate() + index)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const [inspected, setInspected] = useState<number | null>(null);
  const total = Math.round((metric === 'Web' ? 29332 : 274971) * days / 30);
  const weights = Array.from({ length: days }, (_, i) => profile[i % profile.length] + (metric === 'API' ? Math.sin(i * .8) * 5 : 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  const values = weights.map(v => Math.round(total * v / sum));
  values[days - 1] += total - values.reduce((a, b) => a + b, 0);
  const peak = Math.max(...values);
  const selected = inspected ?? values.indexOf(peak);
  return <section className="card workspace-activity" aria-labelledby="workspace-activity-title">
    <header className="workspace-section-head">
      <h2 id="workspace-activity-title">Workspace activity</h2>
      <div className="workspace-chart-controls"><GlassDatePicker value={range} label={rangeLabel(range)} onChange={next => { setStoredRange({ from: next.from.toISOString(), to: next.to.toISOString() }); setInspected(null); }} /><div className="workspace-segment" aria-label="Activity source">{(['Web', 'API'] as const).map(source => <button type="button" key={source} aria-pressed={metric === source} onClick={() => { setMetric(source); setInspected(null); }}>{source}</button>)}</div></div>
    </header>
    <div className="workspace-activity-body">
      <div className="workspace-activity-summary">
        <span className="workspace-eyebrow">{metric === 'Web' ? 'Page views' : 'API requests'}</span>
        <strong className="workspace-big-number">{integer.format(total)}</strong>
        <p className="workspace-comparison"><mark>↗ {metric === 'Web' ? '18.7' : '22.9'}%</mark> vs. previous period</p>
        <dl className="workspace-key-values">
          <div><dt>{metric === 'Web' ? 'Unique visitors' : 'Success rate'}</dt><dd>{metric === 'Web' ? integer.format(Math.round(21119 * days / 30)) : '99.2%'}</dd></div>
          <div><dt>{metric === 'Web' ? 'Avg. session' : 'p95 latency'}</dt><dd>{metric === 'Web' ? '2m 46s' : '250 ms'}</dd></div>
          <div><dt>Daily average</dt><dd>{integer.format(Math.round(total / days))}</dd></div>
        </dl>
      </div>
      <div className="workspace-dot-chart" role="slider" tabIndex={0} aria-label={`Inspect daily ${metric === 'Web' ? 'page views' : 'API requests'}`} aria-valuemin={1} aria-valuemax={days} aria-valuenow={selected + 1} aria-valuetext={`${date(selected)}, ${integer.format(values[selected])}`}
        onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setInspected(Math.max(0, Math.min(days - 1, selected + (event.key === 'ArrowLeft' ? -1 : 1)))); } }}
        onPointerMove={event => { const box = event.currentTarget.getBoundingClientRect(); setInspected(Math.max(0, Math.min(days - 1, Math.floor((event.clientX - box.left) / box.width * days)))); }} onPointerLeave={() => setInspected(null)}>
        <div className="workspace-chart-reading"><span>{date(selected)}</span><strong>{integer.format(values[selected])}</strong></div>
        <svg viewBox="0 0 900 190" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          {values.map((value, column) => Array.from({ length: 12 }, (_, row) => <circle key={`${column}-${row}`} cx={(column + .5) * 900 / days} cy={172 - row * 13} r={Math.min(3.8, 900 / days / 3)} fill={row < Math.round(value / peak * 12) ? column === selected ? '#578521' : '#1d2923' : '#e9ede9'} />))}
        </svg>
        <div className="workspace-chart-labels">{Array.from({ length: Math.min(5, days) }, (_, i) => Math.round(i * (days - 1) / Math.max(1, Math.min(5, days) - 1))).map(day => <span key={day}>{date(day)}</span>)}</div>
      </div>
    </div>
    <footer className="workspace-activity-foot"><span><i />Daily {metric === 'Web' ? 'page views' : 'API requests'}<small>{days} days · Sample data</small></span><button type="button" className="workspace-text-action" onClick={() => onNavigate(metric === 'Web' ? 'Web Analytics' : 'API Analytics')}>Open {metric === 'Web' ? 'web' : 'API'} analytics <ArrowUpRight size={14} /></button></footer>
  </section>;
}
