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
  id: string; name: string; path: string; method: 'GET' | 'POST';
  service: 'Horizon' | 'Soroban RPC' | 'Indexer'; icon: ElementType;
  lifecycle: 'Active' | 'Inactive' | 'Archived'; health: Health;
  requests: number; p50: number; p95: number; errorRate: number;
};

// Stable layout fixtures. Live collection is not inferred from these statuses.
const endpoints: Endpoint[] = [
  { id:'account', name:'Account lookup', path:'/accounts/{id}', method:'GET', service:'Horizon', icon:Users, lifecycle:'Active', health:'slow', requests:82410, p50:92, p95:420, errorRate:.4 },
  { id:'transactions', name:'Submit transaction', path:'/transactions', method:'POST', service:'Horizon', icon:ArrowLeftRight, lifecycle:'Active', health:'healthy', requests:48320, p50:128, p95:250, errorRate:.9 },
  { id:'assets', name:'Asset directory', path:'/assets', method:'GET', service:'Horizon', icon:Boxes, lifecycle:'Active', health:'healthy', requests:37845, p50:76, p95:150, errorRate:.2 },
  { id:'payments', name:'Payment details', path:'/payments/{id}', method:'GET', service:'Horizon', icon:Wallet, lifecycle:'Active', health:'healthy', requests:29726, p50:116, p95:220, errorRate:1.1 },
  { id:'ledger', name:'Ledger history', path:'/ledgers', method:'GET', service:'Horizon', icon:Layers3, lifecycle:'Active', health:'healthy', requests:16320, p50:65, p95:140, errorRate:.1 },
  { id:'operations', name:'Account operations', path:'/accounts/{id}/operations', method:'GET', service:'Horizon', icon:Code2, lifecycle:'Active', health:'healthy', requests:12480, p50:84, p95:180, errorRate:.2 },
  { id:'simulate', name:'Simulate transaction', path:'simulateTransaction', method:'POST', service:'Soroban RPC', icon:Code2, lifecycle:'Active', health:'errors', requests:9850, p50:210, p95:480, errorRate:2.4 },
  { id:'contract', name:'Contract events', path:'getEvents', method:'POST', service:'Soroban RPC', icon:Radio, lifecycle:'Active', health:'healthy', requests:8420, p50:104, p95:230, errorRate:.2 },
  { id:'balance', name:'Token balances', path:'/balances/{account}', method:'GET', service:'Indexer', icon:Wallet, lifecycle:'Active', health:'healthy', requests:7210, p50:54, p95:120, errorRate:.1 },
  { id:'health', name:'Network health', path:'getHealth', method:'POST', service:'Soroban RPC', icon:ShieldCheck, lifecycle:'Active', health:'healthy', requests:6700, p50:32, p95:75, errorRate:0 },
  { id:'offers', name:'Order book', path:'/order_book', method:'GET', service:'Horizon', icon:ArrowLeftRight, lifecycle:'Active', health:'healthy', requests:5420, p50:96, p95:200, errorRate:.3 },
  { id:'trade', name:'Trade history', path:'/trades', method:'GET', service:'Horizon', icon:ArrowUpDown, lifecycle:'Active', health:'healthy', requests:3890, p50:78, p95:160, errorRate:.2 },
  { id:'entries', name:'Ledger entries', path:'getLedgerEntries', method:'POST', service:'Soroban RPC', icon:Database, lifecycle:'Active', health:'slow', requests:2740, p50:160, p95:390, errorRate:.5 },
  { id:'contract-data', name:'Contract storage', path:'/contracts/{id}/storage', method:'GET', service:'Indexer', icon:Database, lifecycle:'Active', health:'healthy', requests:1800, p50:62, p95:130, errorRate:.1 },
  { id:'network', name:'Network information', path:'getNetwork', method:'POST', service:'Soroban RPC', icon:Globe2, lifecycle:'Active', health:'healthy', requests:1240, p50:41, p95:95, errorRate:0 },
  { id:'status', name:'Transaction status', path:'getTransaction', method:'POST', service:'Soroban RPC', icon:FileText, lifecycle:'Active', health:'healthy', requests:600, p50:52, p95:115, errorRate:.1 },
  { id:'effects', name:'Account effects', path:'/accounts/{id}/effects', method:'GET', service:'Horizon', icon:Radio, lifecycle:'Inactive', health:'idle', requests:0, p50:0, p95:0, errorRate:0 },
  { id:'fees', name:'Fee statistics', path:'/fee_stats', method:'GET', service:'Horizon', icon:Clock3, lifecycle:'Inactive', health:'idle', requests:0, p50:0, p95:0, errorRate:0 },
  { id:'pool', name:'Liquidity pools', path:'/liquidity_pools', method:'GET', service:'Horizon', icon:Boxes, lifecycle:'Inactive', health:'idle', requests:0, p50:0, p95:0, errorRate:0 },
  { id:'legacy', name:'Legacy transaction feed', path:'/v1/transactions', method:'GET', service:'Indexer', icon:FileText, lifecycle:'Archived', health:'idle', requests:0, p50:0, p95:0, errorRate:0 },
];
const tabs = ['Active', 'Inactive', 'Archived', 'All endpoints'] as const;
const number = new Intl.NumberFormat('en-US');
const healthLabel: Record<Health, string> = { healthy:'Healthy', slow:'Elevated latency', errors:'Errors detected', idle:'No traffic' };

function RequestHistory({ endpoint, tick }: { endpoint: Endpoint;tick:number }) {
  return <span className="api-request-history" role="img" aria-label={`${endpoint.name}: ${healthLabel[endpoint.health]}. Sample activity in 48 half-hour intervals.`}>
    {Array.from({length:48}, (_, i) => {
      const failed = endpoint.health === 'errors' && [14,27,35].includes((i+tick)%48);
      const slow = endpoint.health === 'slow' && [31,32,33,34,35].includes((i+tick)%48);
      const idle = endpoint.health === 'idle' || (i + endpoint.requests) % 29 === 0;
      return <i key={i} className={failed ? 'failed' : slow ? 'slow' : idle ? 'idle' : ''} />;
    })}
  </span>;
}

export function ApiAnalyticsPage({ onAction }: { onAction?: (action: string) => void }) {
  const stream=useSampleAnalyticsStream();
  const currentEndpoints=useMemo(()=>advanceEndpointSamples(endpoints,stream.tick).map((row,i)=>{
    const n=stream.tick;
    if(!n||row.lifecycle!=='Active')return row;
    const wave=Math.sin(n*.87+i*1.3);
    return {...row,p50:Math.round(row.p50*(1+wave*.11)),p95:Math.round(row.p95*(1+wave*.085)),errorRate:Math.max(0,row.errorRate*(1+Math.sin(n*.79+i)*.09))};
  }),[stream.tick]);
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
    <AnalyticsWidgetBoard mode="api" widgets={['health','volume','failures','latency']} {...stream} onRunningChange={stream.setRunning} endpoints={filtered} onEndpoint={id=>{setCopied(false);setSelectedId(id);}} onFilter={value=>{setTab('Active');setHealth(value);setPage(0);tableViewport.current?.scrollIntoView({behavior:'smooth',block:'center'});}}/>
    <div className="api-explorer-grid"><div className="api-directory-main">
    <header className="api-directory-heading"><h2>Endpoints</h2></header>
    <section className="api-endpoint-directory" aria-label="API endpoint directory">
      <BoardTabs label="Endpoint views">
        {tabs.map(label => <button type="button" key={label} aria-pressed={tab === label} onClick={() => { setTab(label); setPage(0); }}>{label==='Active'?<Activity/>:label==='Inactive'?<CirclePause/>:label==='Archived'?<Archive/>:<Layers3/>}{label}<span>{label === 'All endpoints' ? endpoints.length : endpoints.filter(endpoint => endpoint.lifecycle === label).length}</span></button>)}
      </BoardTabs>
      <div className="api-directory-filters">
        <AnimatedDropdown label="Filter API service" className="api-service-control" icon={<Layers3 size={14}/>} value={service} onValueChange={value => { setService(value); setPage(0); }} options={dropdownOptions(['All services','Horizon','Soroban RPC','Indexer'])}/>
        <AnimatedDropdown label="Filter HTTP method" className="api-method-control" icon={<Code2 size={14}/>} value={method} onValueChange={value => { setMethod(value); setPage(0); }} options={dropdownOptions(['Any method','GET','POST'])}/>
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
            <td><RequestHistory tick={stream.tick} endpoint={endpoint}/></td>
            <td><div className="api-status-actions"><span className={`api-health-tag is-${endpoint.health}`}><i/>{healthLabel[endpoint.health]}</span><button type="button" className="api-open-endpoint" aria-label={`Details for ${endpoint.name}`} onClick={() => { setCopied(false); setSelected(endpoint); }}><ChevronRight size={14}/></button></div></td>
          </tr>; })}</tbody>
        </table>
        {visible.length === 0 && <div className="api-directory-empty"><Search size={20}/><strong>No endpoints match these filters</strong><p>Try a different service, status or search.</p><button type="button" onClick={reset}>Clear filters</button></div>}
      </div>
      <footer className="api-directory-footer"><span>{filtered.length ? `Showing ${currentPage * pageSize + 1}-${Math.min((currentPage + 1) * pageSize,filtered.length)} of ${filtered.length} endpoints` : '0 endpoints'}{hasFilters && <button type="button" onClick={reset}>Clear filters</button>}</span><nav aria-label="Endpoint pagination"><button type="button" aria-label="Previous endpoint page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14}/></button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" aria-label="Next endpoint page" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}><ChevronRight size={14}/></button></nav></footer>
    </section>
    </div><AnalyticsWidgetBoard mode="api" widgets={['traces']} group="requests" toolbar={false} {...stream} onRunningChange={stream.setRunning} endpoints={filtered} onEndpoint={id=>{setCopied(false);setSelectedId(id);}}/></div>
    <dialog ref={details} className="api-endpoint-dialog" aria-labelledby="api-endpoint-detail-title" onClose={() => setSelected(null)} onClick={e => { if (e.target === e.currentTarget) details.current?.close(); }}>
      {selected && <><header><span>Endpoint details <small>Sample data</small></span><button type="button" aria-label="Close endpoint details" onClick={() => details.current?.close()}><X size={16}/></button></header><h2 id="api-endpoint-detail-title">{selected.name}</h2><p><code>{selected.method} {selected.path}</code></p><span className={`api-health-tag is-${selected.health}`}><i/>{healthLabel[selected.health]}</span><dl>{[['Service',selected.service],['Lifecycle',selected.lifecycle],['Requests',number.format(selected.requests)],['p50 latency',selected.p50 ? selected.p50+' ms' : 'No traffic'],['p95 latency',selected.p95 ? selected.p95+' ms' : 'No traffic'],['Error rate',selected.requests ? selected.errorRate+'%' : 'No traffic']].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="api-detail-history"><span>Last 24 hours</span><RequestHistory tick={stream.tick} endpoint={selected}/></div><button type="button" className="api-copy-route" onClick={async () => { try { await navigator.clipboard.writeText(selected.path); setCopied(true); } catch { setCopied(false); setCopyError(true); } }}>{copied ? <Check size={13}/> : <Copy size={13}/>} {copied ? 'Copied' : 'Copy route'}</button>{copyError && <p className="api-copy-error" role="alert">Clipboard is unavailable. Select and copy the route above.</p>}</>}
    </dialog>
  </div>;
}
