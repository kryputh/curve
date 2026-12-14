import { Fragment, useId, useMemo, useState } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, ArrowRight, Check, ChartArea, ChartColumn, ChevronDown, Code2, Copy, FileText, Info } from 'lucide-react';
import type { MainNavView } from './Sidebar';
import { rangeLabel, type DateRange } from './ui/glass-date-picker';
import { previewForRange, rollingPreviewRange, type PreviewObservation } from './overview-preview-period';
import './overview-systems.css';

// Visual study: owner-supplied expandable lists / activity chart and ReUI's
// Area Charts 1 on 21st.dev: https://21st.dev/@sean0205/components/area-charts-1.
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 0 });
const axisNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
type Reading = ReturnType<typeof previewForRange>;
type Props = { range: DateRange; readings: Reading[]; samples: PreviewObservation[][]; onNavigate: (view: MainNavView) => void; onRangeChange: (range: DateRange, label?: string) => void };
type ActivityRow = { id: string; name: string; route: string; share: number; state: 'Collected' | 'Healthy' | 'Elevated latency' | 'Errors detected'; service: string; detail: string; latency?: number; method?: string };

const websiteRows: ActivityRow[] = [
  { id: 'home', name: 'Home', route: '/', share: .34, state: 'Collected', service: 'Website tracker', detail: 'Primary landing page and first-time visits.' },
  { id: 'docs', name: 'Documentation', route: '/docs', share: .23, state: 'Collected', service: 'Website tracker', detail: 'Developer guides and integration documentation.' },
  { id: 'explorer', name: 'Transaction explorer', route: '/tools/transaction-explorer', share: .18, state: 'Collected', service: 'Website tracker', detail: 'Visits to the transaction exploration tool.' },
  { id: 'integrations', name: 'Integrations', route: '/integrations', share: .11, state: 'Collected', service: 'Website tracker', detail: 'Collection source and integration setup pages.' },
  { id: 'analytics', name: 'Analytics', route: '/analytics', share: .09, state: 'Collected', service: 'Website tracker', detail: 'Page traffic within the analytics interface.' },
  { id: 'status', name: 'Network status', route: '/status', share: .05, state: 'Collected', service: 'Website tracker', detail: 'Network availability and service information.' },
];
const endpointRows: ActivityRow[] = [
  { id: 'account', name: 'Account lookup', route: '/accounts/{id}', method: 'GET', share: .30, state: 'Healthy', service: 'Horizon', latency: 210, detail: 'Account details and balance lookups.' },
  { id: 'transaction', name: 'Submit transaction', route: '/transactions', method: 'POST', share: .24, state: 'Healthy', service: 'Horizon', latency: 250, detail: 'Transaction submission requests.' },
  { id: 'assets', name: 'Asset directory', route: '/assets', method: 'GET', share: .18, state: 'Healthy', service: 'Horizon', latency: 150, detail: 'Asset listing and discovery requests.' },
  { id: 'events', name: 'Contract events', route: 'getEvents', method: 'POST', share: .12, state: 'Elevated latency', service: 'Soroban RPC', latency: 420, detail: 'Contract event queries with a higher sample response time.' },
  { id: 'simulate', name: 'Simulate transaction', route: 'simulateTransaction', method: 'POST', share: .10, state: 'Errors detected', service: 'Soroban RPC', latency: 480, detail: 'Transaction simulation; review error and latency details.' },
  { id: 'health', name: 'Network health', route: 'getHealth', method: 'POST', share: .06, state: 'Healthy', service: 'Soroban RPC', latency: 75, detail: 'Network health checks and availability queries.' },
];

function ActivityList({ kind, total, hasData, onNavigate }: { kind: 'website' | 'api'; total: number; hasData: boolean; onNavigate: Props['onNavigate'] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copyState, setCopyState] = useState('');
  const id = useId().replaceAll(':', '');
  const api = kind === 'api';
  const rows = api ? endpointRows : websiteRows;
  const destination = api ? 'API Analytics' : 'Web Analytics';
  const toggle = (row: ActivityRow) => { setExpanded(current => current === row.id ? null : row.id); setCopyState(''); };
  const copy = async (route: string) => {
    try { await navigator.clipboard.writeText(route); setCopyState('Copied'); }
    catch { setCopyState('Select the route to copy it'); }
  };
  return <section className="ov-activity-list" aria-labelledby={`${id}-title`}>
    <header className="ov-list-heading"><div><h2 id={`${id}-title`}>{api ? 'Endpoint activity' : 'Website activity'}</h2><p>{api ? 'Request volume and latency. Expand to inspect.' : 'Most active pages. Expand a row for details.'}</p></div><button type="button" onClick={() => onNavigate(destination)}>View all<ArrowRight size={13}/></button></header>
    <table className="ov-activity-table"><caption className="ov-sr-only">{api ? 'Sample endpoint activity' : 'Sample page activity'} for the selected period</caption><colgroup><col style={{width:'40%'}}/><col style={{width:'23%'}}/><col style={{width:'13%'}}/><col style={{width:'18%'}}/><col style={{width:'6%'}}/></colgroup><thead className="ov-sr-only"><tr><th>{api ? 'Endpoint' : 'Page'}</th><th>Status</th><th>{api ? 'Requests' : 'Views'}</th><th>{api ? 'p95 latency' : 'Share'}</th><th>Details</th></tr></thead><tbody>
      {!hasData ? <tr><td colSpan={5} className="ov-table-empty">No observations in this range.</td></tr> : rows.map(row => {
        const open = expanded === row.id;
        const count = Math.round(total * row.share);
        const stateClass = row.state === 'Errors detected' ? 'error' : row.state === 'Elevated latency' ? 'warning' : 'success';
        return <Fragment key={row.id}><tr className={`ov-activity-row${open ? ' is-open' : ''}`} onClick={() => toggle(row)}>
          <td><span className="ov-activity-name">{api ? <Code2 size={14}/> : <FileText size={14}/>}<strong title={row.name}>{row.name}</strong></span></td>
          <td><span className={`ov-row-status ${stateClass}`}>{stateClass === 'success' ? <Check size={10}/> : <i/>}{row.state === 'Elevated latency' ? 'Latency' : row.state === 'Errors detected' ? 'Errors' : row.state}</span></td>
          <td title={count.toLocaleString()}>{compact.format(count)}</td>
          <td>{api ? `${row.latency} ms` : `${Math.round(row.share * 100)}%`}</td>
          <td><button type="button" className="ov-expand-row" aria-label={`${open ? 'Hide' : 'Show'} ${row.name} details`} aria-expanded={open} aria-controls={`${id}-${row.id}`} onClick={event => { event.stopPropagation(); toggle(row); }}><ChevronDown size={14}/></button></td>
        </tr>{open && <tr><td colSpan={5} className="ov-expanded-cell"><section id={`${id}-${row.id}`} className="ov-row-details" aria-label={`${row.name} details`}>
          <p>{row.detail}</p><dl><div><dt>Source</dt><dd>{row.service}</dd></div><div><dt>{api ? 'Requests' : 'Page views'}</dt><dd>{count.toLocaleString()}</dd></div><div><dt>Route</dt><dd><code>{row.method ? `${row.method} ` : ''}{row.route}</code></dd></div></dl>
          <footer><span role="status">{copyState || 'Preview observation'}</span><div><button type="button" onClick={() => copy(row.route)}><Copy size={12}/>{copyState === 'Copied' ? 'Copied' : 'Copy route'}</button><button type="button" onClick={() => onNavigate(destination)}>Open analytics<ArrowRight size={12}/></button></div></footer>
        </section></td></tr>}</Fragment>;
      })}
    </tbody></table>
    <footer className="ov-list-foot"><span><i/>Aggregated preview</span><span>{hasData ? `${rows.length} ${api ? 'endpoints' : 'pages'}` : 'No observations'}</span></footer>
  </section>;
}

function UsageChart({ range, readings, samples, onNavigate, onRangeChange }: Props) {
  const [source, setSource] = useState<'Web' | 'API'>('Web');
  const [mode, setMode] = useState<'area' | 'bars'>('area');
  const [visible, setVisible] = useState({ current: true, previous: true });
  const id = useId().replaceAll(':', '');
  const index = source === 'Web' ? 1 : 2;
  const reading = readings[index];
  const previousRange = useMemo(() => {
    const duration = range.to.getTime() - range.from.getTime() + 1;
    return { from: new Date(range.from.getTime() - duration), to: new Date(range.from.getTime() - 1) };
  }, [range]);
  const previous = useMemo(() => previewForRange(samples[index], previousRange), [samples,index,previousRange]);
  const data = reading.points.map((point, i) => ({ label: point.label.replace(' · UTC',''), current: point.value, previous: previous.points[i]?.value ?? null }));
  const tickCount = Math.min(7, data.length);
  const dateTicks = Array.from({ length: tickCount }, (_, i) => data[Math.round(i * (data.length - 1) / Math.max(1, tickCount - 1))].label);
  const days = Math.max(1, Math.round((range.to.getTime() - range.from.getTime() + 1) / 86400000));
  const currentColor = source === 'Web' ? '#087ff5' : '#ea580c';
  const previousColor = '#0e9e9a';
  return <section className="ov-usage-panel" aria-labelledby="ov-usage-title">
    <header className="ov-usage-heading"><div className="ov-usage-identity"><span><ArrowsActivity/></span><div><h2 id="ov-usage-title">Usage activity</h2><p>{rangeLabel(range)} · UTC</p></div></div><div className="ov-usage-controls">
      <div className="ov-control-group" aria-label="Activity source">{(['Web','API'] as const).map(name => <button type="button" key={name} aria-pressed={source === name} onClick={() => setSource(name)}>{name}</button>)}</div>
      <div className="ov-control-group ov-chart-modes" aria-label="Chart display"><button type="button" aria-label="Area chart" aria-pressed={mode === 'area'} onClick={() => setMode('area')}><ChartArea size={15}/></button><button type="button" aria-label="Bar chart" aria-pressed={mode === 'bars'} onClick={() => setMode('bars')}><ChartColumn size={15}/></button></div>
      <div className="ov-control-group" aria-label="Quick reporting period">{[7,30].map(value => <button type="button" key={value} aria-pressed={days === value} onClick={() => onRangeChange(rollingPreviewRange(value),value === 7 ? '7 days' : '1 month')}>{value}D</button>)}</div>
      <button type="button" className="ov-chart-open" aria-label={`Open ${source === 'Web' ? 'web' : 'API'} analytics`} onClick={() => onNavigate(source === 'Web' ? 'Web Analytics' : 'API Analytics')}><ArrowRight size={15}/></button>
    </div></header>
    <div className="ov-usage-reading"><div><strong title={reading.total.toLocaleString()}>{reading.hasData ? compact.format(reading.total) : '—'}</strong><span>{source === 'Web' ? 'page views' : 'API requests'}</span></div><div className="ov-chart-legend">{(['current','previous'] as const).map(key => <button type="button" key={key} aria-pressed={visible[key]} onClick={() => setVisible(state => ({ ...state,[key]:!state[key] }))}><i style={{ background: key === 'current' ? currentColor : previousColor,opacity:visible[key] ? 1 : .25 }}/>{key === 'current' ? 'Selected period' : 'Previous period'}</button>)}</div></div>
    <div className="ov-full-chart" aria-label={`${source} usage chart`}>
      {!reading.hasData || (!visible.current && !visible.previous) ? <div className="ov-chart-empty">{reading.hasData ? 'Choose a series above to display activity.' : 'No observations in the selected range.'}</div> : <ResponsiveContainer width="100%" height="100%" minWidth={0}><ComposedChart data={data} margin={{ top:8,right:24,bottom:0,left:0 }} accessibilityLayer>
        <defs><linearGradient id={`usage-fill-${id}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={currentColor} stopOpacity=".16"/><stop offset="1" stopColor={currentColor} stopOpacity=".015"/></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="#dde3df" strokeDasharray="3 4"/>
        <XAxis dataKey="label" axisLine={false} tickLine={false} ticks={dateTicks} interval={0} minTickGap={38} tick={{fill:'#111',fontSize:10}} height={26}/>
        <YAxis axisLine={false} tickLine={false} tickFormatter={value => axisNumber.format(Number(value))} tick={{fill:'#111',fontSize:10}} width={40} allowDecimals={false}/>
        <Tooltip cursor={{stroke:'#1118',strokeDasharray:'3 3'}} content={({active,payload,label}) => active && payload?.length ? <div className="ov-usage-tooltip"><strong>{String(label)} · UTC</strong>{payload.map(entry => <span key={String(entry.dataKey)}><i style={{background:entry.color}}/>{entry.dataKey === 'current' ? 'Selected' : 'Previous'}<b>{typeof entry.value === 'number' ? entry.value.toLocaleString() : 'Unknown'}</b></span>)}</div> : null}/>
        {mode === 'area' ? <>{visible.current && <Area type="monotone" dataKey="current" stroke={currentColor} strokeWidth={1.8} fill={`url(#usage-fill-${id})`} dot={false} activeDot={{r:4,stroke:'#fff',strokeWidth:2}} isAnimationActive={false}/>} {visible.previous && <Area type="monotone" dataKey="previous" stroke={previousColor} strokeWidth={1.5} strokeDasharray="4 4" fill="transparent" dot={false} activeDot={{r:3,stroke:'#fff',strokeWidth:1.5}} isAnimationActive={false}/>}</> : <>{visible.current && <Bar dataKey="current" fill={currentColor} maxBarSize={11} radius={[2,2,0,0]} isAnimationActive={false}/>} {visible.previous && <Bar dataKey="previous" fill={previousColor} maxBarSize={11} radius={[2,2,0,0]} isAnimationActive={false}/>}</>}
      </ComposedChart></ResponsiveContainer>}
    </div>
    <footer className="ov-usage-footer"><span><Info size={11}/>Illustrative preview</span><span>{reading.cadence} totals · equal-period comparison</span></footer>
  </section>;
}

function ArrowsActivity() { return <Activity size={16} strokeWidth={1.8}/>; }

export default function OverviewSystems(props: Props) {
  return <div className="overview-systems"><div className="ov-activity-grid"><ActivityList kind="website" total={props.readings[1].total} hasData={props.readings[1].hasData} onNavigate={props.onNavigate}/><ActivityList kind="api" total={props.readings[2].total} hasData={props.readings[2].hasData} onNavigate={props.onNavigate}/></div><UsageChart {...props}/></div>;
}
