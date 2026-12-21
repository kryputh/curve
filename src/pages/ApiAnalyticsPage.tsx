import {useProjectResource} from '../connected/workspace';
import { BoardTabs, CommandSearch } from '../components/BoardUIControls';
import { useEffect, useMemo, useRef, useState, type ElementType } from 'react';
import {
  Activity, CirclePause, Archive, ArrowLeftRight, ArrowUpDown, Boxes, Check, ChevronDown, ChevronLeft,
  ChevronRight, Clock3, Code2, Copy, Database, FileText, Globe2, Layers3,
  Radio, Search, ShieldCheck, Users, Wallet, X,
} from 'lucide-react';
import './api-directory.css';
import AnimatedDropdown, { dropdownOptions } from '../components/ui/animated-dropdown';
import { useAnalyticsPreference } from '../components/useAnalyticsPreference';
import '../components/analytics-finish.css';
import { HeroBanner } from '../components/HeroBanner';
import { AnalyticsWidgetBoard } from '../components/analytics/AnalyticsWidgetBoard';
import { useSampleAnalyticsStream } from '../components/analytics/useSampleAnalyticsStream';
import { advanceEndpointSamples } from '../lib/analytics-widget-model';
import './api-overview-cards.css';

type Health = 'healthy' | 'slow' | 'errors' | 'idle';
type Endpoint = {

  id:string;name:string;path:string;method:string;service:string;icon:ElementType;
  lifecycle:'Active'|'Inactive'|'Archived';health:Health;requests:number;p50:number;p95:number;errorRate:number;
  serviceKey:string;methodKey:string;lastSeenAt:string;
};
type EndpointRecord=Omit<Endpoint,'health'|'p50'|'p95'|'name'|'lifecycle'|'icon'|'method'|'service'> & {
  method:string|null;service:string|null;health:string;p50Latency:number|null;p95Latency:number|null
};
const tabs = ['Active', 'Inactive', 'Archived', 'All endpoints'] as const;
const number = new Intl.NumberFormat('en-US');
const healthLabel: Record<Health, string> = { healthy:'Healthy', slow:'Elevated latency', errors:'Errors detected', idle:'Unknown' };

function RequestHistory({endpoint}:{endpoint:Endpoint}){
 const params=new URLSearchParams({path:endpoint.path,method:endpoint.methodKey,service:endpoint.serviceKey});
 const {data,error}=useProjectResource<{slots:{start:string;health:string;requests:number|null}[]}>('endpoint-history?'+params,60000);
 return <span className="api-request-history" role="img" aria-label={error??endpoint.name+' · last 24 hours'}>
 {data?.slots.map(slot=><i key={slot.start} title={slot.start+' · '+(slot.requests??'No observations')} className={slot.health==='errors'?'failed':slot.health==='elevated-latency'?'slow':slot.health==='healthy'?'':'idle'}/>)}
 </span>
}
export function ApiAnalyticsPage({onAction}:{onAction?:(action:string)=>void}){
 const stream=useSampleAnalyticsStream(false);
 const {data,error}=useProjectResource<{endpoints:EndpointRecord[];nextOffset:number|null}>('endpoints?days=1&limit=100',30000);
 const currentEndpoints=useMemo<Endpoint[]>(()=>data?.endpoints.map(row=>({
  ...row,name:[row.method,row.path].filter(Boolean).join(' '),method:row.method??'Unknown',service:row.service??'Unattributed',
  icon:Code2,lifecycle:'Active',health:row.health==='elevated-latency'?'slow':row.health==='unknown'?'idle':row.health as Health,
  p50:row.p50Latency??NaN,p95:row.p95Latency??NaN
 }))??[],[data]);
  const [tab, setTab] = useAnalyticsPreference<typeof tabs[number]>('api-tab', 'Active');
  const [service, setService] = useAnalyticsPreference('api-service', 'All services');
  const [method, setMethod] = useAnalyticsPreference('api-method', 'Any method');
  const [health, setHealth] = useAnalyticsPreference('api-health', 'Any status');
  const [query, setQuery] = useAnalyticsPreference('api-query', '');
  const [sortByName, setSortByName] = useAnalyticsPreference('api-sort', false);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(12);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected=currentEndpoints.find(endpoint=>endpoint.id===selectedId)??null;
  const setSelected=(endpoint:Endpoint|null)=>setSelectedId(endpoint?.id??null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const tableViewport = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = tableViewport.current;
    if (!element) return;
    const resize = () => {
      const rowHeight = parseFloat(getComputedStyle(element).getPropertyValue('--api-row-height')) || 36;
      const headerHeight = element.querySelector('thead')?.getBoundingClientRect().height ?? 32;
      setPageSize(Math.max(4, Math.min(24, Math.floor((element.clientHeight - headerHeight) / rowHeight))));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const dialog = details.current;
    setCopyError(false);
    if (selected && dialog && !dialog.open) dialog.showModal();
    if (!selected && dialog?.open) dialog.close();
  }, [selected?.id]);

  const filtered = currentEndpoints.filter(endpoint =>
    (tab === 'All endpoints' || endpoint.lifecycle === tab) &&
    (service === 'All services' || endpoint.service === service) &&
    (method === 'Any method' || endpoint.method === method) &&
    (health === 'Any status' || endpoint.health === health) &&
    `${endpoint.name} ${endpoint.path} ${endpoint.service}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (sortByName) filtered.sort((a,b) => a.name.localeCompare(b.name));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const hasFilters = service !== 'All services' || method !== 'Any method' || health !== 'Any status' || query !== '';
  const reset = () => { setService('All services'); setMethod('Any method'); setHealth('Any status'); setQuery(''); setPage(0); };


  return <div className="page-container analytics-page api-analytics-view api-compact-view">
    <HeroBanner variant="api" heading={{label:'API analytics',title:'Every request. A clearer picture.',subtitle:'Follow service health, investigate errors and inspect endpoint performance.'}} onAction={onAction}/>
    {error&&<p role="alert">{error}</p>}{data?.nextOffset!=null&&<p>Showing the top 100 endpoints by requests.</p>}<AnalyticsWidgetBoard mode="api" widgets={['health','volume','failures','latency']} {...stream} onRunningChange={stream.setRunning} endpoints={filtered} onEndpoint={id=>{setCopied(false);setSelectedId(id);}} onFilter={value=>{setTab('Active');setHealth(value);setPage(0);tableViewport.current?.scrollIntoView({behavior:'smooth',block:'center'});}}/>
    <div className="api-explorer-grid"><div className="api-directory-main">
    <header className="api-directory-heading"><h2>Endpoints</h2></header>
    <section className="api-endpoint-directory" aria-label="API endpoint directory">
      <BoardTabs label="Endpoint views">
        {tabs.map(label => <button type="button" key={label} aria-pressed={tab === label} onClick={() => { setTab(label); setPage(0); }}>{label==='Active'?<Activity/>:label==='Inactive'?<CirclePause/>:label==='Archived'?<Archive/>:<Layers3/>}{label}<span>{label === 'All endpoints' ? currentEndpoints.length : currentEndpoints.filter(endpoint => endpoint.lifecycle === label).length}</span></button>)}
      </BoardTabs>
      <div className="api-directory-filters">
        <AnimatedDropdown label="Filter API service" className="api-service-control" icon={<Layers3 size={14}/>} value={service} onValueChange={value => { setService(value); setPage(0); }} options={dropdownOptions(['All services',...new Set(currentEndpoints.map(row=>row.service))])}/>
        <AnimatedDropdown label="Filter HTTP method" className="api-method-control" icon={<Code2 size={14}/>} value={method} onValueChange={value => { setMethod(value); setPage(0); }} options={dropdownOptions(['Any method',...new Set(currentEndpoints.map(row=>row.method))])}/>
        <AnimatedDropdown label="Filter endpoint status" className="api-health-control" icon={<ShieldCheck size={14}/>} value={health} onValueChange={value => { setHealth(value); setPage(0); }} options={[{value:'Any status',label:'Any status'},...Object.entries(healthLabel).map(([value,label]) => ({value,label}))]}/>
        <CommandSearch><Search size={14}/><input aria-label="Search API endpoints" placeholder="Search endpoints..." value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}/>{query && <button type="button" aria-label="Clear endpoint search" onClick={() => setQuery('')}><X size={14}/></button>}</CommandSearch>
        <button type="button" className="api-directory-sort" aria-pressed={sortByName} onClick={() => { setSortByName(!sortByName); setPage(0); }}><ArrowUpDown size={14}/>{sortByName ? 'Name A-Z' : 'Default order'}</button>
      </div>
      <div className="api-directory-table-viewport" ref={tableViewport}>
        <table className="api-directory-table">
          <colgroup><col className="api-name-column"/><col className="api-history-column"/><col className="api-status-column"/></colgroup>
          <thead><tr><th scope="col">Endpoint</th><th scope="col"><span title="48 half-hour intervals">Last 24 hours</span></th><th scope="col">Status</th></tr></thead>
          <tbody>{visible.map(endpoint => { const Icon = endpoint.icon; return <tr key={endpoint.id}>
            <td><button type="button" className="api-endpoint-identity" onClick={() => { setCopied(false); setSelected(endpoint); }}><Icon size={16} strokeWidth={1.5}/><span><strong>{endpoint.name}</strong></span></button></td>
            <td><RequestHistory endpoint={endpoint}/></td>
            <td><div className="api-status-actions"><span className={`api-health-tag is-${endpoint.health}`}><i/>{healthLabel[endpoint.health]}</span><button type="button" className="api-open-endpoint" aria-label={`Details for ${endpoint.name}`} onClick={() => { setCopied(false); setSelected(endpoint); }}><ChevronRight size={14}/></button></div></td>
          </tr>; })}</tbody>
        </table>
        {visible.length === 0 && <div className="api-directory-empty"><Search size={20}/><strong>{hasFilters?'No endpoints match these filters':'No endpoints recorded yet'}</strong><p>{hasFilters?'Try a different service, status or search.':'API endpoints, latency histograms, and status checks will appear once telemetry starts arriving.'}</p>{hasFilters && <button type="button" onClick={reset}>Clear filters</button>}</div>}
      </div>
      <footer className="api-directory-footer"><span>{filtered.length ? `Showing ${currentPage * pageSize + 1}-${Math.min((currentPage + 1) * pageSize,filtered.length)} of ${filtered.length} endpoints` : '0 endpoints'}{hasFilters && <button type="button" onClick={reset}>Clear filters</button>}</span><nav aria-label="Endpoint pagination"><button type="button" aria-label="Previous endpoint page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14}/></button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" aria-label="Next endpoint page" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}><ChevronRight size={14}/></button></nav></footer>
    </section>
    </div><AnalyticsWidgetBoard mode="api" widgets={['traces']} group="requests" toolbar={false} {...stream} onRunningChange={stream.setRunning} endpoints={filtered} onEndpoint={id=>{setCopied(false);setSelectedId(id);}}/></div>
    <dialog ref={details} className="api-endpoint-dialog" aria-labelledby="api-endpoint-detail-title" onClose={() => setSelected(null)} onClick={e => { if (e.target === e.currentTarget) details.current?.close(); }}>
      {selected && <><header><span>Endpoint details <small>Today · UTC</small></span><button type="button" aria-label="Close endpoint details" onClick={() => details.current?.close()}><X size={16}/></button></header><h2 id="api-endpoint-detail-title">{selected.name}</h2><p><code>{selected.method} {selected.path}</code></p><span className={`api-health-tag is-${selected.health}`}><i/>{healthLabel[selected.health]}</span><dl>{[['Service',selected.service],['Lifecycle',selected.lifecycle],['Requests',number.format(selected.requests)],['p50 latency',Number.isFinite(selected.p50) ? selected.p50+' ms' : 'Unavailable'],['p95 latency',Number.isFinite(selected.p95) ? selected.p95+' ms' : 'Unavailable'],['Error rate',selected.requests ? selected.errorRate+'%' : 'Unavailable']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="api-detail-history"><span>Last 24 hours</span><RequestHistory endpoint={selected}/></div><button type="button" className="api-copy-route" onClick={async () => { try { await navigator.clipboard.writeText(selected.path); setCopied(true); } catch { setCopied(false); setCopyError(true); } }}>{copied ? <Check size={13}/> : <Copy size={13}/>} {copied ? 'Copied' : 'Copy route'}</button>{copyError && <p className="api-copy-error" role="alert">Clipboard is unavailable. Select and copy the route above.</p>}</>}
    </dialog>
  </div>;
}
