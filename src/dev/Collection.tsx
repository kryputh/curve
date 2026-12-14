import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  Users,
  Globe2,
  Layers3,
  Network,
  ChevronRight,
  BarChart3,
  CodeXml,
  Timer,
  CircleCheck,
  Copy,
  FolderPlus,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  TriangleAlert,
  Terminal,
  Radio,
  Check,
  Orbit,
} from 'lucide-react';
import type { Project, Integration, Overview } from './DevelopmentApp';
import type { Source } from './ProjectSetup';
import type { View } from './Workspace';

const number = (n?: number | null) => (n == null ? '—' : n.toLocaleString('en', { maximumFractionDigits: 1 }));
const measured = (s: unknown) => s === 'connected' || s === 'synthetic';
export function Directory({
  projects,
  rows,
  busy,
  change,
  approve,
}: {
  projects: Project[];
  rows: Overview[];
  busy: boolean;
  change: (id: string, v?: View) => void;
  approve?: (id: string) => Promise<void>;
}) {
  const [search, set] = useState(''),
    [network, filter] = useState('all');
  const list = projects.filter(
    (p) =>
      (network === 'all' || p.network === network) &&
      [p.name, p.domain].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="live-panel">
      <div className="flow-line">
        <div className="flow-search">
          <Search />
          <input
            type="search"
            placeholder="Search projects or domains"
            value={search}
            aria-label="Search projects"
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <select aria-label="Filter by network" value={network} onChange={(e) => filter(e.target.value)}>
          <option value="all">All networks</option>
          <option value="mainnet">Mainnet</option>
          <option value="testnet">Testnet</option>
        </select>
      </div>
      <div className="flow-table">
        <table>
          <thead>
            <tr>
              {['Project', 'Network', 'Page views', 'API requests', 'Collection', ''].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const o = rows.find((r) => r.project.id === p.id);
              const pending = p.enrollment === 'pending',
                active = !!o && (o.metrics.pageviews > 0 || o.metrics.apiRequests > 0);
              return (
                <tr key={p.id}>
                  <td>
                    <button className="project-link" onClick={() => change(p.id)}>
                      <span>
                        <Orbit />
                      </span>
                      <div>
                        <strong>{p.name}</strong>
                        {p.domain}
                      </div>
                    </button>
                  </td>
                  <td>{p.network === 'mainnet' ? 'Mainnet' : 'Testnet'}</td>
                  <td>{number(o?.metrics.pageviews)}</td>
                  <td>{number(o?.metrics.apiRequests)}</td>
                  <td>
                    <span className={'flow-badge ' + (active ? 'ok' : '')}>
                      {pending
                        ? 'Pending approval'
                        : busy
                          ? 'Checking…'
                          : !o
                            ? 'Unavailable'
                            : active
                              ? 'Activity recorded'
                              : 'No activity'}
                    </span>
                  </td>
                  <td>
                    {pending && approve ? (
                      <button className="action" onClick={() => void approve(p.id)}>
                        Approve
                      </button>
                    ) : (
                      <button
                        className="action"
                        onClick={() => change(p.id, active ? 'Overview' : 'Integrations')}
                      >
                        {active ? 'Overview' : 'Set up'}
                        <ChevronRight />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p>
          No matching projects.{' '}
          <button
            onClick={() => {
              set('');
              filter('all');
            }}
          >
            Clear filters
          </button>
        </p>
      )}
    </section>
  );
}

export function Performance({
  view,
  data,
  navigate,
  connect,
}: {
  view: View;
  data?: Overview;
  navigate: (v: View) => void;
  connect: (s: Source) => void;
}) {
  const m = data?.metrics,
    available = (k: Source) => measured(data?.sourceStatus?.[k]);
  type Tile = [typeof Users, string, number | null | undefined, string, Source, string];
  const visitors: Tile = [Users, 'Visitors', data?.web?.visitors ?? m?.visitors, '', 'web', 'Unique visitors'];
  const views: Tile = [Layers3, 'Page views', m?.pageviews, '', 'web', 'Website traffic'];
  const requests: Tile = [CodeXml, 'API requests', m?.apiRequests, '', 'api', 'Accepted requests'];
  const latency: Tile = [Timer, 'P95 latency', m?.p95Latency, ' ms', 'api', '95th percentile'];
  const tiles: Tile[] =
    view === 'Web analytics'
      ? [
          visitors,
          views,
          [Timer, 'Avg. session', m?.avgDuration, ' s', 'web', 'Time per visit'],
          [ArrowUpRight, 'Bounce rate', m?.bounceRate, '%', 'web', 'Single-page sessions'],
        ]
      : view === 'API analytics'
        ? [
            requests,
            [TriangleAlert, 'Error rate', m?.errorRate, '%', 'api', 'HTTP 4xx and 5xx'],
            [Timer, 'P50 latency', m?.p50Latency, ' ms', 'api', 'Median duration'],
            latency,
          ]
        : [visitors, views, requests, latency];
  const [detail, show] = useState(-1);
  return (
    <>
      <div className="signal-grid">
        {tiles.map(([Icon, label, n, unit, src, note], i) => {
          const valid = available(src) && n != null;
          const values = data?.series.slice(-42).map((d) => d[src]) ?? [];
          const peak = Math.max(1, ...values);
          return (
            <button
              key={label}
              className="signal"
              disabled={!data}
              aria-expanded={detail === i}
              onClick={() => show(detail === i ? -1 : i)}
            >
              <header>
                <span>
                  <Icon />
                </span>
                {label}
                {data && <ArrowRight />}
              </header>
              <strong>{valid ? number(n) + unit : '—'}</strong>
              <span>{note}</span>
              <div className="signal-bars" aria-hidden="true">
                {!data ? (
                  <i className="zero-rule" />
                ) : valid && ['Page views', 'API requests'].includes(label) ? (
                  values.map((v, j) => <i key={j} style={{ height: Math.max(2, (v / peak) * 100) + '%' }} />)
                ) : (
                  <span>
                    {valid ? 'View details' : src === 'web' ? 'Website tracking' : 'API telemetry'}{' '}
                    <ChevronRight />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
      {tiles[detail] && (
        <section className="live-panel flow-line">
          <div>
            <h3>
              {tiles[detail][1]} · {tiles[detail][5]}
            </h3>
            <p>
              {available(tiles[detail][4])
                ? 'Source connected. Open the detailed breakdown for this period.'
                : 'No measured value for this period. Check your source and send traffic to your application.'}
            </p>
          </div>
          <button
            className="action primary"
            onClick={() => {
              const k = tiles[detail][4];
              if (!available(k) || view !== 'Overview') connect(k);
              else navigate(k === 'web' ? 'Web analytics' : 'API analytics');
            }}
          >
            {available(tiles[detail][4]) && view === 'Overview' ? 'Open analytics' : 'Check connection'}
            <ArrowRight />
          </button>
        </section>
      )}
    </>
  );
}

type Props = {
  project: Project;
  source: Source;
  setSource: (s: Source) => void;
  integration: Integration | null;
  check: () => Promise<void>;
  open: (v: View) => void;
  connectWeb: () => Promise<void>;
  connectingWeb: boolean;
  keyBusy: boolean;
  issuedKey: string;
  changeKey: (action: 'rotate' | 'revoke') => Promise<void>;
  copy: (value: string) => Promise<void>;
  loading: boolean;
  webStatus: string;
  apiStatus: string;
};
export function Connections({
  project,
  source,
  setSource,
  integration,
  check,
  open,
  connectWeb,
  connectingWeb,
  keyBusy,
  issuedKey,
  changeKey,
  copy,
  loading,
  webStatus,
  apiStatus,
}: Props) {
  const [stage, go] = useState(0);
  const [checked, setChecked] = useState(false);
  const web = source === 'web';
  const connected = measured(web ? webStatus : apiStatus);
  const pending = project.enrollment === 'pending';
  const code = (value: string) => (
    <div className="flow-code">
      <pre>{value}</pre>
      <button aria-label="Copy code" onClick={() => void copy(value)}>
        <Copy />
      </button>
    </div>
  );
  return (
    <div className="source-grid">
      <section className="live-panel">
        <h2>Project connections</h2>
        <p>{project.domain}</p>
        {(['web', 'api'] as const).map((k) => (
          <button
            key={k}
            className="source-row"
            aria-pressed={k === source}
            onClick={() => {
              setSource(k);
              go(0);
              setChecked(false);
            }}
          >
            {k === 'web' ? <Globe2 /> : <Terminal />}
            <span>
              <strong>{k === 'web' ? 'Website tracking' : 'API telemetry'}</strong>
              {measured(k === 'web' ? webStatus : apiStatus)
                ? 'Connected'
                : pending
                  ? 'Pending approval'
                  : 'Awaiting data'}
            </span>
            <ChevronRight />
          </button>
        ))}
      </section>
      <section className="live-panel source-config">
        <div className="flow-line">
          <h2>{web ? 'Website tracking' : 'API telemetry'}</h2>
          <span className={'flow-badge ' + (connected ? 'ok' : '')}>
            {connected ? 'Connected' : pending ? 'Pending approval' : 'Waiting for data'}
          </span>
        </div>
        <div className="progress-tabs">
          {['Configure', 'Install', 'Verify'].map((v, i) => (
            <button
              key={v}
              aria-current={stage === i ? 'step' : undefined}
              disabled={i > stage}
              onClick={() => go(i)}
            >
              <span>{stage > i ? <Check /> : i + 1}</span>
              {v}
            </button>
          ))}
        </div>
        {!integration ? (
          <p role="status">Retrieving connection details…</p>
        ) : pending ? (
          <p>Approval is required before this project can collect data. Contact your workspace operator.</p>
        ) : (
          <>
            {stage === 0 &&
              (web ? (
                <>
                  <h3>Register {project.domain}</h3>
                  {integration.script ? (
                    <p>Your website script is ready to install.</p>
                  ) : integration.canProvision ? (
                    <>
                      <p>
                        Register this domain with the workspace analytics provider to generate your website script.
                      </p>
                      <button className="action primary" disabled={connectingWeb} onClick={connectWeb}>
                        {connectingWeb ? 'Registering…' : 'Register domain'}
                      </button>
                    </>
                  ) : (
                    <p role="status">
                      Website tracking is unavailable. Your workspace operator needs to configure the analytics
                      provider and pinned tracker before a script can be issued.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <h3>Set your server environment</h3>
                  <p>Use your project write key in place of the placeholder. Keep it out of client code.</p>
                  {code(
                    'CURVE_ENDPOINT=' +
                      integration.endpoint +
                      '\nCURVE_SERVICE_NAME=' +
                      project.domain.replace(/[^a-z0-9.-]/gi, '-').slice(0, 80) +
                      '\nCURVE_API_KEY=<project-write-key>',
                  )}
                </>
              ))}
            {stage === 1 &&
              (web ? (
                <>
                  <h3>Install in your website header</h3>
                  <p>Paste this snippet before the closing head tag on each page you want to measure.</p>
                  {integration.script && code(integration.script)}
                </>
              ) : (
                <>
                  <h3>Load CDK before your HTTP server</h3>
                  <p>Install the CDK archive from your Curve distribution. Replace the path with its location.</p>
                  {code('npm install /path/to/curve-analytics-cdk-0.1.0.tgz')}
                  <p>Add this as the first import in your Node.js entry point, then restart your service.</p>
                  {code("import '@curve-analytics/cdk/register';")}
                  <details>
                    <summary>Already using an OpenTelemetry Collector?</summary>
                    {code(integration.serverExample)}
                  </details>
                </>
              ))}
            {stage === 2 && (
              <>
                <h3>{connected ? 'Data received' : web ? 'Visit your website' : 'Send a request to your API'}</h3>
                <p role="status">
                  {connected
                    ? 'Your source has reported data today (UTC).'
                    : checked
                      ? 'No data received yet. Check your configuration, allow time for export, then check again.'
                      : 'Generate traffic, then check for observations from this project.'}
                </p>
                {!connected && (
                  <button
                    className="action"
                    disabled={loading}
                    onClick={async () => {
                      await check();
                      setChecked(true);
                    }}
                  >
                    <RefreshCw />
                    {loading ? 'Checking…' : 'Check for data'}
                  </button>
                )}
              </>
            )}
            <footer>
              {stage > 0 ? (
                <button className="action" onClick={() => go(stage - 1)}>
                  Back
                </button>
              ) : (
                <span />
              )}
              {stage < 2 ? (
                <button
                  className="action primary"
                  disabled={web && !integration.script}
                  onClick={() => go(stage + 1)}
                >
                  {stage === 0 ? 'Installation instructions' : 'Verify connection'}
                  <ArrowRight />
                </button>
              ) : (
                connected && (
                  <button className="action primary" onClick={() => open(web ? 'Web analytics' : 'API analytics')}>
                    Open analytics
                    <ArrowRight />
                  </button>
                )
              )}
            </footer>
            {!web && project.permissions?.manageKeys && (
              <details open={!!issuedKey}>
                <summary>Manage write key</summary>
                <p>Rotating or revoking the key stops existing exporters until reconfigured.</p>
                {issuedKey && (
                  <>
                    <p>Save this new key before leaving this page.</p>
                    {code(issuedKey)}
                  </>
                )}
                <div className="flow-tools">
                  <button disabled={keyBusy} className="action" onClick={() => changeKey('rotate')}>
                    <KeyRound />
                    Rotate key
                  </button>
                  <button disabled={keyBusy} className="action danger" onClick={() => changeKey('revoke')}>
                    Revoke key
                  </button>
                </div>
              </details>
            )}
            <details>
              <summary>Collection and privacy</summary>
              {integration.privacyNotes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </details>
          </>
        )}
      </section>
    </div>
  );
}
