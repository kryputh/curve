import {UnconnectedReports} from '../components/reports/ReportInbox';
﻿import { useState, type CSSProperties } from 'react';
import { Braces, CodeXml, FileCheck2, Globe2, Layers3, LockKeyhole, Plus, SlidersHorizontal } from 'lucide-react';
import { GlassDatePicker, lastDays, type DateRange } from '../components/ui/glass-date-picker';
import { ToolMesh, type ToolMeshCategory } from '../components/ui/tool-mesh';
import { integrationBrandArtwork } from '../components/integration-brand-assets';
import { customReportingPeriod } from './reportingPeriod';
import {ConnectionHub} from '../components/ConnectionHub';
import { Performance } from './Collection';
import { AcceptInvitation } from './Management';
import type { View } from './Workspace';

type Period = ReturnType<typeof customReportingPeriod>;
const dayKey = (d: Date) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const calendarDate = (key: string) => new Date(key + 'T12:00:00');
export function PeriodPicker({
  days,
  range,
  change,
}: {
  days: number;
  range: Period | null;
  change: (d: number, r: Period | null) => void;
}) {
  const today = calendarDate(new Date().toISOString().slice(0, 10));
  const value = range ? { from: calendarDate(range.from), to: calendarDate(range.to) } : lastDays(days, today);
  const label = range
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(
        value.from,
        value.to,
      )
    : 'Last ' + days + ' days';
  function commit(v: DateRange, preset?: string) {
    if (preset) {
      change(Number(preset.split(' ')[1]), null);
      return;
    }
    const next = customReportingPeriod(dayKey(v.from), dayKey(v.to));
    change(next.days, next);
  }
  return (
    <GlassDatePicker
      label={label}
      value={value}
      onChange={commit}
      maxDate={today}
      maxDays={731}
      className="workspace-period"
    />
  );
}

const mesh: ToolMeshCategory[] = integrationBrandArtwork.map((app) => ({
  job: app?.name ?? 'Curve',
  tools: [app ? { name: app.name, logo: app.src, fullColor: true } : { name: 'Curve', logo: '/curve-mark.svg' }],
}));
function NetworkArt() {
  return (
    <div className="source-mesh" aria-hidden="true">
      <ToolMesh
        categories={mesh}
        accent="#15803d"
        fadeInto="#f6faf7"
        style={{ '--color-foreground': '#111111' } as CSSProperties}
      />
    </div>
  );
}
function EmptyTable({ title, headers, copy }: { title: string; headers: string[]; copy: string }) {
  return (
    <section className="live-panel empty-data">
      <h2>{title}</h2>
      <div className="flow-table">
        <table>
          <thead>
            <tr>
              {headers.map((th) => (
                <th key={th}>{th}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={headers.length}>
                <span>{copy}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Props = {
  view: View;
  account: string;
  days: number;
  create: () => void;
  navigate: (v: View) => void;
  join: (id: string) => Promise<void>;
};
export function FirstVisit({ view, account, days, create, navigate, join }: Props) {
  const [joining,setJoining]=useState(false);
  const cards = <Performance view={view} navigate={navigate} connect={() => navigate('Integrations')} />;
  switch (view) {
    case 'Overview':
      return (
        <>
          {cards}
          <section className="launch-project">
            <div className="launch-copy">
              <span className="launch-label">
                <span />
                <span />
                <span /> Workspace setup
              </span>
              {joining ? <>
              <h2>Join a project</h2>
              <p>Paste the one-time invitation key from the project owner. Use the account they invited.</p>
              <AcceptInvitation inline onJoin={join}/>
              <button type="button" className="join-other" onClick={()=>setJoining(false)}>Back to project setup</button>
              </> : <><h2>Create your first project</h2>
              <p>
                Start with your domain and Stellar network. Connect a website or API to see your first activity
                here.
              </p>
              <button className="action primary" onClick={create}>
                <Plus />
                Create project
              </button>
              <button type="button" className="join-other" onClick={()=>setJoining(true)}>Join a project</button></> }
            </div>
            <NetworkArt />
          </section>
        </>
      );
    case 'Projects':
      return (
        <section className="live-panel empty-directory">
          <div className="directory-mark">
            <Layers3 />
          </div>
          <h2>Add your first project</h2>
          <p>Choose Add project above to track your website and API together.</p>
          <div className="directory-steps">
            {['Project details', 'Choose a source', 'Review and create'].map((title, i) => (
              <span key={title}>
                <b>{i + 1}</b>
                {title}
              </span>
            ))}
          </div>
        </section>
      );
    case 'Integrations':
      return <ConnectionHub />;
    case 'Reports': return <UnconnectedReports/>;
    case 'API analytics':
      return (
        <>
          {cards}
          <EmptyTable
            title="Endpoint performance"
            headers={['Endpoint', 'Requests', 'HTTP status', 'Error rate', 'P50', 'P95']}
            copy="Connect a service to see requests grouped by endpoint."
          />
        </>
      );
    case 'Web analytics':
      return (
        <>
          {cards}
          <div className="visit-pair">
            <EmptyTable title="Top pages" headers={['Page', 'Views']} copy="No page views recorded." />
            <EmptyTable title="Referrers" headers={['Source', 'Visits']} copy="No referrals recorded." />
          </div>
        </>
      );
    case 'Evidence room':
      return (
        <>
          <div className="visit-pair evidence-preview">
            <div className="live-panel">
              <h2>Evidence library</h2>
              {['Website activity', 'API requests', 'Collection quality'].map((t, i) => (
                <details key={t}>
                  <summary>{t}</summary>
                  <p>
                    {
                      [
                        'Includes page views, visitors and the selected date range.',
                        'Includes normalized endpoints, response codes and latency.',
                        'Shows exclusions, measurement coverage and limitations.',
                      ][i]
                    }
                  </p>
                </details>
              ))}
            </div>
            <section className="live-panel empty-directory">
              <div className="directory-mark">
                <FileCheck2 />
              </div>
              <h2>No evidence collected</h2>
              <p>After you connect a source, inspect the observations behind your reports here.</p>
            </section>
          </div>
        </>
      );
    case 'Team & access':
      return (
        <section className="live-panel">
          <h2>Your account</h2>
          <div className="member-line account-owner">
            <b>{account.slice(0, 2).toUpperCase()}</b>
            <strong>{account}</strong>
            <span className="flow-badge ok">You</span>
          </div>
          <p>Membership and invitations are managed per project.</p>
        </section>
      );
    case 'Data confidence':
      return (
        <div className="live-panel empty-confidence">
          <h2>Source coverage</h2>
          {['Website tracking', 'API telemetry'].map((name, i) => (
            <div className="catalog-line" key={name}>
              {i ? <CodeXml /> : <Globe2 />}
              <strong>{name}</strong>
              <span>Not connected</span>
            </div>
          ))}
          <h3>Observed days · 0 / {days}</h3>
          <div className="empty-days" aria-hidden="true" style={{ backgroundSize: 100 / Math.min(days, 90) + '% 100%' }} />
          <p>Coverage starts when Curve receives the first observation.</p>
        </div>
      );
    case 'Settings':
      return (
        <section className="live-panel">
          <h2>Project preferences</h2>
          {['Project name', 'Display time zone', 'Notifications'].map((t) => (
            <div className="catalog-line" key={t}>
              <SlidersHorizontal />
              <strong>{t}</strong>
              <LockKeyhole />
            </div>
          ))}
          <p>Select a project to manage these preferences.</p>
        </section>
      );
    default:
      return null;
  }
}
