import { useEffect, useState } from 'react';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed');
  return body;
}
const format = (value?: number | null) => value == null ? '—' : new Intl.NumberFormat('en', {maximumFractionDigits: 1}).format(value);
type History = {
  status: string; pageviews: number; visitorDays: number; missingDays: string[];
  bounceRate?: number | null; avgDuration?: number | null;
  series: {date: string; pageviews: number; dailyVisitors: number; capturedAt: string}[];
};

export function WebHistory({projectId, query}: {projectId: string; query: string}) {
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    request<History>(`/api/projects/${projectId}/web-history?${query}`, {signal: controller.signal})
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [projectId, query]);
  return <section className="panel">
    <div className="panel-header"><div><h2>Stored daily history</h2><p>Completed UTC days in this period, retained for 24 months.</p></div></div>
    {error ? <p className="error-message" role="alert">{error}</p> : !data ? <p className="empty-small">Loading stored history…</p> : <>
      <div className="comparison-controls">
        <span>{format(data.pageviews)} recorded page views</span>
        <span>{format(data.visitorDays)} visitor-days</span>
        <span>{data.series.length} captured days · {data.missingDays.length} missing days</span>
      </div>
      <p className="empty-small">{data.status === 'not-configured' ? 'Connect website analytics to begin collecting history.' : data.status === 'awaiting-completed-day'
        ? 'The first snapshot is captured after a complete UTC day.'
        : 'Visitor-days add each day’s visitor estimate. They are not unique visitors over the whole period. Missing days are not counted as zero.'}</p>
      {!!data.series.length && <details className="history-details"><summary>Inspect captured daily totals</summary>
        <div className="table-wrap"><table><thead><tr><th>UTC day</th><th>Page views</th><th>Daily visitors</th><th>Captured at (UTC)</th></tr></thead>
          <tbody>{data.series.map(row => <tr key={row.date}><td>{row.date}</td><td>{format(row.pageviews)}</td><td>{format(row.dailyVisitors)}</td><td>{row.capturedAt.replace('T',' ').replace('.000Z','')}</td></tr>)}</tbody>
        </table></div>
      </details>}
      {!!data.missingDays.length && <details className="history-details"><summary>Inspect missing days</summary><p>{data.missingDays.join(', ')}</p></details>}
    </>}
  </section>;
}

