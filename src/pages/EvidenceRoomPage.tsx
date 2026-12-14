import { BoardTabs, CommandSearch } from '../components/BoardUIControls';
import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BarChart2, Check, Clock, Code2, Download, Eye, FileText, Globe2, Layers3, Pencil, Search, Share2, ShieldCheck, Trash2, Users, X, Zap } from 'lucide-react';
import { GlassDatePicker, lastDays } from '../components/ui/glass-date-picker';
import { HeroBanner } from '../components/HeroBanner';
import { SwipeableList, type SwipeAction, type SwipeableListItem } from '../components/motion/swipeable-list';
import { RecordsDialog } from '../components/records/RecordsDialog';
import { EvidenceFilePreview } from '../components/records/EvidenceFilePreview';
import { EvidenceGlassFolder } from '../components/records/EvidenceGlassFolder';
import { csvText, displayDate, downloadRecord, readEvidenceFile, removeEvidenceFile, useRecordStorage } from '../components/records/record-utils';
import './records-workspace.css';

type Evidence = { id: string; title: string; type: string; source: string; confidence: number | null; date: string; notes: string; status: string; filename?: string; size?: number; history: string[] };
const evidenceTabs = [
  { name: 'All evidence', icon: Layers3 },
  { name: 'Reports', icon: FileText },
  { name: 'Integrations', icon: Code2 },
  { name: 'Data exports', icon: Download },
  { name: 'Project activity', icon: Activity },
];
const initialEvidence: Evidence[] = [
  { id: 'monthly-usage', title: 'Evidence Report', type: 'Report', source: 'Web + API', confidence: 98, date: '2026-11-30T12:00:00Z', status: 'Sample', notes: 'A consolidated snapshot of website and API usage. Includes visitor counts, requests, error rates and latency.', history: ['Sample report added', 'Web and API snapshots included'] },
  { id: 'api-proof', title: 'API Integration Proof', type: 'Integration', source: 'API analytics', confidence: 96, date: '2026-11-29T09:00:00Z', status: 'Sample', notes: 'OpenTelemetry integration record with service coverage and observed endpoint status.', history: ['Sample integration record added', 'Service metadata attached'] },
  { id: 'web-verification', title: 'Website Tracking Verification', type: 'Verification', source: 'Web analytics', confidence: 97, date: '2026-11-28T10:00:00Z', status: 'Sample', notes: 'Website tracker configuration and collection coverage snapshot.', history: ['Sample tracker record added'] },
  { id: 'activity-summary', title: 'Project Activity Summary', type: 'Activity', source: 'System', confidence: 94, date: '2026-11-27T08:00:00Z', status: 'Sample', notes: 'Project changes, integrations and reporting activity.', history: ['Sample activity summary added'] },
  { id: 'raw-export', title: 'Raw Data Export', type: 'Data export', source: 'Web + API', confidence: 98, date: '2026-11-26T12:00:00Z', status: 'Sample', notes: 'Aggregated metrics snapshot. No visitor identifiers are included.', history: ['Sample aggregate export added'] },
];
const metrics = [
  { label: 'Visitors', value: '21,119', source: 'Web tracker', icon: Users, color: '#16a34a', bg: '#dcfce7' },
  { label: 'Page views', value: '29,332', source: 'Web tracker', icon: Eye, color: '#2563eb', bg: '#dbeafe' },
  { label: 'API requests', value: '274,971', source: 'OpenTelemetry', icon: Zap, color: '#d97706', bg: '#fef3c7' },
  { label: 'Error rate', value: '0.8%', source: 'OpenTelemetry', icon: AlertTriangle, color: '#dc2626', bg: '#fee2e2' },
  { label: 'p95 latency', value: '250 ms', source: 'OpenTelemetry', icon: Clock, color: '#7c3aed', bg: '#ede9fe' },
] as const;

const detailTabs = [
  { name: 'Summary', icon: FileText },
  { name: 'Data & charts', icon: BarChart2 },
  { name: 'Sources', icon: Layers3 },
  { name: 'Verification', icon: ShieldCheck },
  { name: 'Activity', icon: Clock },
] as const;

const typeVisual: Record<string, { color: string; bg: string }> = {
  Report: { color: '#15803d', bg: '#dcfce7' },
  Integration: { color: '#7c3aed', bg: '#ede9fe' },
  Verification: { color: '#0284c7', bg: '#e0f2fe' },
  Activity: { color: '#d97706', bg: '#fef3c7' },
  'Data export': { color: '#0f766e', bg: '#ccfbf1' },
};

function EvidenceIcon({ type, size = 17, color }: { type: string; size?: number; color?: string }) {
  const Component = type === 'Integration' ? Code2 : type === 'Verification' ? Globe2 : type === 'Activity' ? Layers3 : type === 'Data export' ? Download : FileText;
  return <Component size={size} strokeWidth={1.85} style={color ? { color } : undefined} className={color ? undefined : 'text-black'} />;
}

export function EvidenceRoomPage({ onAction }: { onAction?: (action: string) => void }) {
  const [records, setRecords] = useRecordStorage<Evidence[]>('curve.ui.evidence.v2', initialEvidence);
  const displayRecords = useMemo(
    () => records.map((r) => (r.id === 'monthly-usage' && r.title === 'Monthly Usage Report' ? { ...r, title: 'Evidence Report' } : r)),
    [records],
  );
  const [tab, setTab] = useState('All evidence');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(() => new URL(location.href).searchParams.get('evidence') || '');
  const [range, setRange] = useState(lastDays(30));
  const [detailTab, setDetailTab] = useState('Summary');
  const [dialog, setDialog] = useState<{ mode: 'view' | 'share' | 'rename' | 'delete'; record?: Evidence } | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const filtered = useMemo(() => displayRecords.filter(record => {
    const tabType = ({ Reports: 'Report', Integrations: 'Integration', 'Data exports': 'Data export', 'Project activity': 'Activity' } as Record<string, string>)[tab];
    const time = new Date(record.date).getTime();
    return (!tabType || record.type === tabType) && time >= new Date(range.from).setHours(0, 0, 0, 0) && time <= new Date(range.to).setHours(23, 59, 59, 999) && `${record.title} ${record.type} ${record.source}`.toLowerCase().includes(query.toLowerCase());
  }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), [displayRecords, tab, range, query]);
  const selected = displayRecords.find(record => record.id === selectedId);
  const reset = () => { setTab('All evidence'); setQuery(''); setRange(lastDays(3650)); };
  const open = (mode: NonNullable<typeof dialog>['mode'], record?: Evidence) => { setError(''); setDialog({ mode, record }); };
  const close = () => { setDialog(null); setError(''); };
  async function download(record: Evidence) {
    if (record.filename) {
      try { const file = await readEvidenceFile(record.id); if (file) { downloadRecord(record.filename, file); setFeedback(`Downloaded ${record.filename}`); return; } } catch { /* Keep the metadata available if original storage is unavailable. */ }
      setFeedback('Original file unavailable. Downloading its metadata snapshot.');
    }
    if (record.type === 'Data export' && record.status === 'Sample') downloadRecord(`${record.title}.csv`, csvText([['Metric', 'Value', 'Dataset'], ...metrics.map(metric => [metric.label, metric.value, 'Sample'])]), 'text/csv;charset=utf-8');
    else downloadRecord(`${record.title}.json`, JSON.stringify({ ...record, dataset: record.status === 'Sample' ? 'Sample data; not live verification' : 'User-uploaded document; not independently verified', metrics: record.status === 'Sample' ? Object.fromEntries(metrics.map(m => [m.label, m.value])) : undefined }, null, 2), 'application/json');
  }
  const shareUrl = (record: Evidence) => { const url = new URL(location.href); url.hash = 'evidence-room'; url.searchParams.set('evidence', record.id); return url.href; };
  const swipeItems: SwipeableListItem[] = useMemo(
    () =>
      filtered.map((record) => {
        const leftActions: SwipeAction[] = [
          {
            id: 'view',
            label: 'View document',
            icon: <Eye size={15} strokeWidth={1.85} className="text-black" />,
            tone: 'primary',
            onClick: () => open('view', record),
          },
          {
            id: 'download',
            label: 'Download',
            icon: <Download size={15} strokeWidth={1.85} className="text-black" />,
            tone: 'primary',
            onClick: () => void download(record),
          },
        ];

        const rightActions: SwipeAction[] = [
          {
            id: 'share',
            label: 'Copy link',
            icon: <Share2 size={15} strokeWidth={1.85} className="text-black" />,
            tone: 'primary',
            onClick: () => open('share', record),
          },
          {
            id: 'rename',
            label: 'Rename',
            icon: <Pencil size={15} strokeWidth={1.85} className="text-black" />,
            tone: 'primary',
            onClick: () => open('rename', record),
          },
          {
            id: 'delete',
            label: 'Delete',
            icon: <Trash2 size={15} strokeWidth={1.85} className="text-black" />,
            tone: 'danger',
            onClick: () => open('delete', record),
          },
        ];

        return {
          id: record.id,
          selected: selectedId === record.id,
          title: record.title,
          description: <span className="ev-context">{record.source} · {record.status}</span>,
          meta: <time className="ev-date" dateTime={record.date}>{new Date(record.date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}</time>,
          leading: <span className="ev-type" style={{background:typeVisual[record.type]?.bg}}><EvidenceIcon type={record.type} color={typeVisual[record.type]?.color} size={16}/></span>,
          leftActions,
          rightActions,
        };
      }),
    [filtered, selectedId],
  );
  const metricTable = (
    <div className="inspector-table-card">
      <table className="records-data-table compact">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Sample value</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(({ label, value, source: src, icon: Icon, color, bg }) => (
            <tr key={label}>
              <td>
                <span className="inspector-metric-cell">
                  <span className="inspector-mini-badge" style={{ backgroundColor: bg, color }}>
                    <Icon size={12} strokeWidth={2} />
                  </span>
                  <span>{label}</span>
                </span>
              </td>
              <td className="inspector-val-cell">{value}</td>
              <td>
                <span className={`inspector-source-pill ${src === 'Web tracker' ? 'is-web' : 'is-api'}`}>
                  {src === 'Web tracker' ? <Globe2 size={11} /> : <Code2 size={11} />}
                  {src}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return <div className="page-container evidence-room-view records-page">
    <HeroBanner variant="evidence" onAction={onAction}/>
    <div className="records-topbar">
      <BoardTabs label="Evidence views">
        {evidenceTabs.map(({ name, icon: Icon }) => (
          <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
            <Icon size={13} strokeWidth={1.75} />
            {name}
          </button>
        ))}
      </BoardTabs>
      <CommandSearch>
        <span className="evidence-search-badge" aria-hidden="true">
          <Search size={12} strokeWidth={2} />
        </span>
        <input aria-label="Search evidence" placeholder="Search evidence..." value={query} onChange={event => setQuery(event.target.value)} />
        {query ? (
          <button type="button" className="evidence-search-clear" aria-label="Clear evidence search" onClick={() => setQuery('')}>
            <X size={12} />
          </button>
        ) : (
          <span className="evidence-search-hint" aria-hidden="true">{filtered.length}</span>
        )}
      </CommandSearch>
    </div>
    {feedback && <div className="records-feedback" role="status"><span>{feedback}</span><button className="records-icon-button" aria-label="Dismiss notification" onClick={() => setFeedback('')}><X size={13}/></button></div>}
    <div className="records-layout" data-filters={false} data-detail={!!selected}>
      <section className="records-panel" aria-label="Evidence list">
        <div className="records-panel-head">
          <h2>{filtered.length} evidence {filtered.length === 1 ? 'item' : 'items'}</h2>
          <GlassDatePicker value={range} onChange={setRange}/>
        </div>
        {filtered.length > 0 ? (
          <SwipeableList
            items={swipeItems}
            actionWidth={48}
            classNames={{
              root: "gap-2",
              title: "text-[13.5px] font-medium tracking-[-0.01em] text-black leading-snug",
            }}
            onItemClick={(item) => {
              setSelectedId(item.id);
              setDetailTab('Summary');
            }}
          />
        ) : (
          <div className="records-empty"><Search size={22}/><strong>No evidence matches these filters</strong><p>Try another search or clear your filters.</p><button className="records-button" onClick={reset}>Clear filters</button></div>
        )}
      </section>
      {!selected && <EvidenceGlassFolder records={filtered} onSelect={id => { setSelectedId(id); setDetailTab('Summary'); }}/>} 
      {selected && (() => {
        const badgeTheme = typeVisual[selected.type] ?? { color: '#15803d', bg: '#dcfce7' };
        return (
          <section className="records-panel records-inspector records-inspector-compact" aria-label="Evidence details">
            <header className="records-detail-title">
              <div className="inspector-title-group">
                <span className="inspector-header-icon" style={{ backgroundColor: badgeTheme.bg, color: badgeTheme.color }}>
                  <EvidenceIcon type={selected.type} size={16} color={badgeTheme.color} />
                </span>
                <div>
                  <h2>{selected.title}</h2>
                  <p>
                    {selected.status === 'Sample'
                      ? 'Sample evidence · Aggregated web and API metrics'
                      : `${selected.filename} · ${((selected.size ?? 0) / 1024).toFixed(1)} KB`}
                  </p>
                </div>
              </div>
              <div className="inspector-header-actions">
                <button className="records-button inspector-download-btn" onClick={() => void download(selected)}>
                  <Download size={12} />Download
                </button>
                <button className="records-icon-button" aria-label="Close evidence details" onClick={() => setSelectedId('')}>
                  <X size={14} />
                </button>
              </div>
            </header>

            <BoardTabs label="Evidence detail tabs">
              {detailTabs.map(({ name, icon: TabIcon }) => (
                <button
                  role="tab"
                  aria-selected={detailTab === name}
                  className={detailTab === name ? 'active' : ''}
                  key={name}
                  onClick={() => setDetailTab(name)}
                >
                  <TabIcon size={12} strokeWidth={1.85} />
                  <span>{name}</span>
                </button>
              ))}
            </BoardTabs>

            {detailTab === 'Summary' && (
              <div className="inspector-section-stack">
                <div className="inspector-summary-prose">
                  <div className="inspector-summary-head">
                    <FileText size={13} style={{ color: '#15803d' }} />
                    <strong>Record summary</strong>
                  </div>
                  <p>{selected.notes || 'No description added.'}</p>
                  <span className="inspector-summary-note">
                    {selected.status === 'Sample'
                      ? 'Illustrative sample. This record does not certify live usage.'
                      : 'Uploaded evidence is stored locally. It has not been independently verified.'}
                  </span>
                </div>
                {selected.status === 'Sample' && (
                  <div className="records-kpis compact">
                    {metrics.map(({ label, value, icon: Icon, color, bg }) => (
                      <div key={label} className="inspector-kpi-cell">
                        <span className="inspector-kpi-head">
                          <span className="inspector-kpi-dot" style={{ backgroundColor: bg, color }}>
                            <Icon size={10} />
                          </span>
                          <span>{label}</span>
                        </span>
                        <strong>{value}</strong>
                        <small>Sample</small>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detailTab === 'Data & charts' &&
              (selected.status === 'Sample' ? (
                metricTable
              ) : (
                <div className="records-empty compact">
                  <FileText size={20} />
                  <strong>Original document attached</strong>
                  <p>Download your file to inspect its contents. Uploaded metrics have not been parsed or verified.</p>
                  <button className="records-button" onClick={() => void download(selected)}>
                    Download original
                  </button>
                </div>
              ))}

            {detailTab === 'Sources' && (
              <div className="inspector-section-stack">
                <div className="inspector-table-card">
                  <table className="records-data-table compact">
                    <thead>
                      <tr>
                        <th>Data source</th>
                        <th>Evidence</th>
                        <th>Collection</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selected.source === 'Web + API' ? ['Web analytics', 'API analytics'] : [selected.source]).map((item) => (
                        <tr key={item}>
                          <td>
                            <span className="inspector-metric-cell">
                              <span
                                className="inspector-mini-badge"
                                style={{
                                  backgroundColor: item === 'Web analytics' ? '#dbeafe' : '#fef3c7',
                                  color: item === 'Web analytics' ? '#2563eb' : '#d97706',
                                }}
                              >
                                {item === 'Web analytics' ? <Globe2 size={12} /> : <Code2 size={12} />}
                              </span>
                              <span>{item}</span>
                            </span>
                          </td>
                          <td>{selected.type}</td>
                          <td>{selected.status === 'Sample' ? 'Sample snapshot' : 'Uploaded file'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="records-note">Private visitor identifiers are excluded from sample exports.</p>
              </div>
            )}

            {detailTab === 'Verification' && (
              <div className="records-summary compact verification-card">
                <div className="inspector-summary-head">
                  <span className="inspector-mini-badge" style={{ backgroundColor: '#dcfce7', color: '#16a34a' }}>
                    <ShieldCheck size={13} />
                  </span>
                  <strong>{selected.status === 'Sample' ? 'Example verification record' : 'Awaiting independent verification'}</strong>
                </div>
                <p>
                  {selected.status === 'Sample'
                    ? `The ${selected.confidence}% score is illustrative. Collection coverage and limitations will be presented here when verified data is connected.`
                    : 'Uploading a file does not verify its contents. No confidence score has been assigned.'}
                </p>
                <span className="records-tags">
                  <span>Provenance recorded</span>
                  <span>{selected.status === 'Sample' ? 'Sample dataset' : 'User supplied'}</span>
                </span>
              </div>
            )}

            {detailTab === 'Activity' && (
              <ol className="records-timeline compact">
                {selected.history.map((item, index) => (
                  <li key={`${item}-${index}`}>
                    <strong>{item}</strong>
                    <span>{displayDate(selected.date)}</span>
                  </li>
                ))}
              </ol>
            )}

            <footer className="records-detail-actions compact">
              <button className="records-button primary" onClick={() => open('view', selected)}>
                <Eye size={13} />View document
              </button>
              <button className="records-button" onClick={() => open('share', selected)}>
                <Share2 size={13} />Share
              </button>
            </footer>
          </section>
        );
      })()}
    </div>
    {dialog && <RecordsDialog title={dialog.mode === 'view' ? 'Evidence document' : dialog.mode === 'share' ? 'Share evidence' : dialog.mode === 'rename' ? 'Rename evidence' : 'Delete evidence'} onClose={close} wide={dialog.mode === 'view'}>
      {dialog.mode === 'view' && dialog.record && <><article className="records-document"><div className="records-document-brand">curve.</div><h2>{dialog.record.title}</h2><p>{dialog.record.notes || 'No description added.'}</p><dl className="records-facts"><div><dt>Added</dt><dd>{displayDate(dialog.record.date)}</dd></div><div><dt>Type</dt><dd>{dialog.record.type}</dd></div><div><dt>Source</dt><dd>{dialog.record.source}</dd></div><div><dt>Status</dt><dd>{dialog.record.status}</dd></div></dl>{dialog.record.status === 'Sample' ? metricTable : <EvidenceFilePreview id={dialog.record.id}/>}<p className="records-note">{dialog.record.filename ? `Attached original: ${dialog.record.filename}. Download to inspect the original file.` : 'Illustrative sample data, not independently verified usage.'}</p></article><div className="records-dialog-actions"><button className="records-button primary" onClick={() => void download(dialog.record!)}><Download size={13}/>Download {dialog.record.filename ? 'original' : 'snapshot'}</button></div></>}
      {dialog.mode === 'share' && dialog.record && <><p>Open this evidence in the same browser workspace. Locally saved documents are not published by sharing this link.</p><label className="records-share-link"><input readOnly aria-label="Evidence link" value={shareUrl(dialog.record)}/><button className="records-button primary" onClick={async () => { try { await navigator.clipboard.writeText(shareUrl(dialog.record!)); setFeedback('Evidence link copied.'); close(); } catch { setError('Select and copy the link above.'); } }}>Copy link</button></label>{error && <p role="alert">{error}</p>}</>}
      {dialog.mode === 'rename' && dialog.record && <form onSubmit={event => { event.preventDefault(); const title = String(new FormData(event.currentTarget).get('title')).trim(); if (!title) return; setRecords(items => items.map(record => record.id === dialog.record!.id ? { ...record, title, history: [...record.history, 'Document renamed'] } : record)); close(); setFeedback('Evidence renamed.'); }}><label>Document title<input name="title" defaultValue={dialog.record.title} required maxLength={120}/></label><div className="records-dialog-actions"><button type="button" className="records-button" onClick={close}>Cancel</button><button className="records-button primary"><Check size={13}/>Save name</button></div></form>}
      {dialog.mode === 'delete' && dialog.record && <><p>Delete <strong>{dialog.record.title}</strong> and its locally stored file? This cannot be undone.</p><div className="records-dialog-actions"><button className="records-button" onClick={close}>Cancel</button><button className="records-button primary" onClick={async () => { try { if (dialog.record!.filename) await removeEvidenceFile(dialog.record!.id); setRecords(items => items.filter(record => record.id !== dialog.record!.id)); if (selectedId === dialog.record!.id) setSelectedId(''); setFeedback('Evidence deleted.'); close(); } catch { setError('Could not delete the stored file. Try again.'); } }}><Trash2 size={13}/>Delete evidence</button></div>{error && <p role="alert">{error}</p>}</>}
    </RecordsDialog>}
  </div>;
}


