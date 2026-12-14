import { type ReactNode } from 'react';
import { Activity, ArrowDownToLine, CalendarDays, Code2, Globe2, Layers3, ShieldCheck } from 'lucide-react';

type Point = { date: string; web: number; api: number };
type DashboardData = {
  metrics: { visitors?: number; pageviews: number; apiRequests: number; errorRate: number; p95Latency: number | null };
  web?: { visitors?: number };
  series: Point[];
  quality: { coverageDays: number; accepted: number; duplicate: number; invalid: number };
  recentEvents: { id: string; type: string; timestamp: string; source: string; disposition?: string }[];
};

const number = (n?: number | null) => (n == null ? '—' : new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(n));

export function OverviewDashboard({
  data,
  days,
  onDaysChange,
  webAvailable,
  apiAvailable,
  sample,
  children,
  onExport,
}: {
  data: DashboardData;
  days: number;
  onDaysChange: (days: number) => void;
  webAvailable: boolean;
  apiAvailable: boolean;
  sample: boolean;
  children: ReactNode;
  onExport: () => void;
}) {
  const coverage = Math.min(100, Math.round((data.quality.coverageDays / days) * 100));
  const totalEvents = (data.metrics.pageviews || 0) + (data.metrics.apiRequests || 0);
  const activeSourcesCount = (webAvailable ? 1 : 0) + (apiAvailable ? 1 : 0);

  const metrics = [
    {
      label: 'Total activity',
      value: number(totalEvents),
      note: 'Accepted events across sources',
    },
    {
      label: 'Observation days',
      value: `${number(data.quality.coverageDays)} / ${days}`,
      note: 'Days with recorded activity',
    },
    {
      label: 'Coverage rate',
      value: `${number(coverage)}%`,
      note: 'Observation window continuity',
    },
    {
      label: 'Connected sources',
      value: `${activeSourcesCount} / 2`,
      note: webAvailable && apiAvailable ? 'Web & API active' : activeSourcesCount === 1 ? '1 source active' : 'Awaiting connection',
    },
  ];

  return (
    <>
      <div className="dashboard-heading">
        <div>
          <div className="dashboard-heading-title">
            <h1>Overview</h1>
            {sample && <span className="preview-label">Sample data</span>}
          </div>
          <p>High-level platform activity, source connectivity, and ingestion coverage</p>
        </div>
        <div className="dashboard-period" role="group" aria-label="Activity period">
          <CalendarDays size={20} />
          {([[1, 'Day'], [7, 'Week'], [30, 'Month']] as const).map(([value, label]) => (
            <button key={value} aria-pressed={days === value} onClick={() => onDaysChange(value)}>
              {label}
            </button>
          ))}
          <select
            className="dashboard-period-menu"
            aria-label="Additional reporting periods"
            value={[1, 7, 30].includes(days) ? '' : days}
            onChange={(e) => onDaysChange(Number(e.target.value))}
          >
            <option value="" disabled />
            <option value="90">90 days</option>
            <option value="365">1 year</option>
          </select>
        </div>
      </div>

      {children}

      <div className="dashboard-metrics">
        {metrics.map(({ label, value, note }) => (
          <article className="dashboard-metric" key={label}>
            <div className="metric-heading">
              <h2>{label}</h2>
            </div>
            <strong>{value}</strong>
            <div className="metric-detail">
              <span className="dashboard-metric-note">{note}</span>
            </div>
          </article>
        ))}
      </div>

      <div className="dashboard-bottom">
        <section className="dashboard-panel">
          <div className="dashboard-panel-heading static-heading">
            <span className="dashboard-icon">
              <Layers3 size={22} />
            </span>
            <div>
              <h2>Ingestion sources</h2>
              <p>Connected data streams</p>
            </div>
          </div>
          <div className="collection-row">
            <Globe2 size={20} />
            <span>Website tracking</span>
            <span className={'connection-pill ' + (webAvailable ? 'connected' : '')}>
              {webAvailable ? (sample ? 'Sample' : 'Active') : 'Not linked'}
            </span>
          </div>
          <div className="collection-row">
            <Code2 size={20} />
            <span>API telemetry</span>
            <span className={'connection-pill ' + (apiAvailable ? 'connected' : '')}>
              {apiAvailable ? (sample ? 'Sample' : 'Active') : 'Not linked'}
            </span>
          </div>
        </section>

        <section className="dashboard-panel confidence-panel">
          <div className="dashboard-panel-heading static-heading">
            <span className="dashboard-icon">
              <ShieldCheck size={22} />
            </span>
            <div>
              <h2>Collection coverage</h2>
              <p>Reporting window integrity</p>
            </div>
          </div>
          <strong className="coverage-value">{number(coverage)}%</strong>
          <p>Days with verified ingestion activity</p>
          <div
            className="coverage-track"
            role="meter"
            aria-label="Days with observed activity"
            aria-valuenow={coverage}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${coverage}%` }} />
          </div>
        </section>

        <section className="dashboard-panel recent-panel">
          <div className="dashboard-panel-heading static-heading">
            <span className="dashboard-icon">
              <Activity size={22} />
            </span>
            <div>
              <h2>Recent activity</h2>
              <p>Latest workspace observations · UTC</p>
            </div>
          </div>
          <ol>
            {data.recentEvents.slice(0, 3).map((event, i) => (
              <li key={`${event.id}-${i}`}>
                <i />
                <span>{event.type === 'pageview' ? 'Website observation recorded' : 'API metric observation recorded'}</span>
                <time dateTime={event.timestamp} title={new Date(event.timestamp).toUTCString()}>
                  {new Date(event.timestamp).toLocaleTimeString('en', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hourCycle: 'h23',
                    timeZone: 'UTC',
                  })}
                </time>
              </li>
            ))}
          </ol>
          {!data.recentEvents.length && <p className="recent-empty">No observations yet.</p>}
        </section>
      </div>

      <div className="dashboard-footnote">
        <span>
          {sample
            ? 'Sample traffic for preview. All times in UTC.'
            : 'All observations recorded in UTC.'}
        </span>
        <button onClick={onExport}>
          <ArrowDownToLine size={14} />
          Export CSV
        </button>
      </div>
    </>
  );
}
