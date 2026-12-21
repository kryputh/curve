import {useMemo as useStudioMemo} from 'react';
import {ReportInbox} from '../components/reports/ReportInbox';
import {projectStudio} from '../components/reports/studio';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowRight,
  Braces,
  ChevronRight,
  Layers3,
  Check,
  Clipboard,
  FileBarChart2,
  Globe2,
  Plus,
  ShieldCheck,
  Users,
  X,
  Terminal,
  BookOpen,
  Map,
} from 'lucide-react';
import {api} from "../connected/api";
import { type Project, type Overview } from './DevelopmentApp';
import type { Source } from './ProjectSetup';
type Props = { project: Project; open: boolean; setOpen: (state: boolean) => void };
function useTask() {
  const [error, fail] = useState(''),
    [busy, set] = useState(false);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    fail('');
    set(true);
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
    }
  }
  return { run, busy, fail, error: error ? <p role="alert">{error}</p> : null };
}
function Steps({ step, labels }: { step: number; labels: string[] }) {
  return (
    <div className="progress-tabs">
      {labels.map((label, i) => (
        <div key={label} aria-current={step === i ? 'step' : undefined}>
          <span>{step > i ? <Check /> : i + 1}</span>
          {label}
        </div>
      ))}
    </div>
  );
}
const request = (body: unknown, method = 'POST') => ({ method, body: JSON.stringify(body) });

export function Reports({project,open,setOpen}:Props){
  const studio = useStudioMemo(()=>projectStudio(project,api),[project.id,project.name,project.permissions?.configure]);
  return <ReportInbox key={project.id} studio={studio} start={open} onStart={()=>setOpen(false)}/>;
}

type Member = { id: string; name: string; role: string };
type Invitation = Member & { email: string; version: number; status: string; delivery: { state: string } };
export function Team({ project, open, setOpen, refresh }: Props & { refresh: () => Promise<void> }) {
  const url = '/api/projects/' + project.id;
  const [people, list] = useState<Member[]>([]),
    [invites, pending] = useState<Invitation[]>([]);
  const [tab, setTab] = useState(false),
    [filter, set] = useState('');
  const [name, rename] = useState(''),
    [email, address] = useState(''),
    [role, assign] = useState('Viewer');
  const [step, go] = useState(0);
  const [token, reveal] = useState(''),
    [delivery, state] = useState('');
  const [copied, copy] = useState(false);
  const { error, busy, run, fail } = useTask();
  const permitted = project.permissions?.manageMembers;
  async function load() {
    const r = await api<{ members: Member[] }>(url + '/members');
    list(r.members);
    const i = await api<{ invitations: Invitation[] }>(url + '/invitations?status=pending&limit=50');
    pending(i.invitations);
  }
  useEffect(() => {
    if (permitted) void run(load);
  }, [url, permitted]);
  function close() {
    setOpen(false);
    go(0);
    reveal('');
    rename('');
    address('');
    assign('Viewer');
    copy(false);
    fail('');
  }
  async function invite() {
    const r = await api<{ invitation: Invitation; token: string }>(
      url + '/invitations',
      request({ name: name.trim(), email: email.trim(), role }),
    );
    reveal(r.token);
    state(r.invitation.delivery.state);
    go(2);
    setTab(true);
    await load();
  }
  const members = (tab ? invites : people).filter((p) =>
    (p.name + ' ' + p.role + ' ' + ('email' in p ? p.email : ''))
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  if (!permitted)
    return (
      <section className="live-panel">
        <h2>Team &amp; access</h2>
        <p>Only project managers can view membership and issue invitations.</p>
      </section>
    );
  return (
    <>
      {open && (
        <section className="live-panel">
          <div className="flow-line">
            <h2>Invite a member</h2>
            <button className="action" disabled={busy} onClick={close}>
              <X />
              Close
            </button>
          </div>
          <div className="guided-form">
            <Steps step={step} labels={['Member', 'Review access', 'Invitation']} />
            {step === 0 ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  go(1);
                }}
              >
                <div className="flow-pair">
                  <label>
                    Full name
                    <input value={name} required maxLength={80} onChange={(e) => rename(e.target.value)} />
                  </label>
                  <label>
                    Email address
                    <input type="email" required value={email} onChange={(e) => address(e.target.value)} />
                  </label>
                </div>
                <label>
                  Project role
                  <select value={role} onChange={(e) => assign(e.target.value)}>
                    {['Viewer', 'Editor', 'Admin'].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <footer>
                  <span />
                  <button className="action primary" disabled={!name.trim()}>
                    Review invitation
                    <ArrowRight />
                  </button>
                </footer>
              </form>
            ) : step === 1 ? (
              <>
                <h3>
                  {name} · {role}
                </h3>
                <p>
                  {email} will have {role.toLowerCase()} access to {project.name} after accepting. Invitations
                  expire in seven days.
                </p>
                <footer>
                  <button className="action" disabled={busy} onClick={() => go(0)}>
                    Back
                  </button>
                  <button className="action primary" disabled={busy} onClick={() => run(invite)}>
                    Create invitation
                    <ArrowRight />
                  </button>
                </footer>
              </>
            ) : (
              <>
                <h3>Invitation created</h3>
                <p>
                  {delivery === 'delivery-unconfigured'
                    ? 'Email delivery is disabled. Send this one-time invitation token privately to the recipient.'
                    : 'Delivery status · ' + delivery}
                </p>
                <div className="flow-tools">
                  <button
                    className="action"
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(token);
                        copy(true);
                      })
                    }
                  >
                    <Clipboard />
                    {copied ? 'Copied' : 'Copy invitation token'}
                  </button>
                  <button className="action primary" onClick={close}>
                    Done
                  </button>
                </div>
              </>
            )}
            {error}
          </div>
        </section>
      )}
      <div className="team-totals">
        {[
          ['Members', people.length],
          ['Pending invitations', invites.length],
          ['Admins', people.filter((m) => ['owner', 'admin'].includes(m.role)).length],
        ].map(([title, n]) => (
          <article key={title}>
            <Users />
            <span>{title}</span>
            <strong>{n}</strong>
          </article>
        ))}
      </div>
      <section className="live-panel">
        <div className="flow-line">
          <div className="flow-tools">
            {['Members', 'Invitations'].map((t, i) => (
              <button
                key={t}
                className={'action ' + (tab === !!i ? 'primary' : '')}
                onClick={() => {
                  setTab(!!i);
                  set('');
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search team"
            placeholder="Search team"
            value={filter}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        {!open && error}
        {members.map((m) => (
          <div key={m.id} className="member-line">
            <b>{m.name.slice(0, 2).toUpperCase()}</b>
            <span>
              <strong>{m.name}</strong>
              {'email' in m ? String(m.email) : ''}
            </span>
            {'email' in m && <span className="flow-badge">{m.role}</span>}
            {'email' in m ? (
              <button
                className="action danger"
                disabled={busy}
                onClick={() => {
                  if (confirm('Revoke this invitation?'))
                    void run(async () => {
                      await api(
                        url + '/invitations/' + m.id,
                        request({ expectedVersion: (m as Invitation).version }, 'DELETE'),
                      );
                      await load();
                    });
                }}
              >
                Revoke
              </button>
            ) : m.role === 'owner' ? (
              <span className="flow-badge ok">Owner</span>
            ) : (
              <select
                aria-label={'Role for ' + m.name}
                disabled={busy}
                value={m.role}
                onChange={(e) => {
                  const role = e.target.value;
                  if (confirm('Change ' + m.name + ' to ' + role + '?'))
                    void run(async () => {
                      await api(url + '/members/' + encodeURIComponent(m.id), request({ role }, 'PUT'));
                      await load();
                      await refresh();
                    });
                }}
              >
                {['viewer', 'editor', 'admin'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            )}
          </div>
        ))}
        {!members.length && !busy && (
          <p>{filter ? 'No matches.' : tab ? 'No pending invitations.' : 'No members found.'}</p>
        )}
      </section>
    </>
  );
}

export function Settings({
  project,
  refresh,
  remove,
  notify,
}: {
  project: Project;
  refresh: () => Promise<void>;
  remove: () => void;
  notify: (s: string) => void;
}) {
  const { run, busy, error } = useTask();
  const [data, edit] = useState<{ version: number; name: string; timeZone: string; alerts: boolean }>();
  const url = '/api/projects/' + project.id + '/workspace-settings';
  const load = async () => edit(await api<NonNullable<typeof data>>(url));
  useEffect(() => {
    void run(load);
  }, [url]);
  return (
    <section className="live-panel">
      <h2>Workspace preferences</h2>
      {error}
      {data && (
        <form
          className="guided-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(
                url,
                request(
                  { expectedVersion: data.version, name: data.name, timeZone: data.timeZone, alerts: data.alerts },
                  'PATCH',
                ),
              );
              await load();
              await refresh();
              notify('Preferences saved');
            });
          }}
        >
          <fieldset disabled={!project.permissions?.manageKeys || busy}>
            <label>
              Project name
              <input required value={data.name} onChange={(e) => edit({ ...data, name: e.target.value })} />
            </label>
            <label>
              Display time zone
              <select value={data.timeZone} onChange={(e) => edit({ ...data, timeZone: e.target.value })}>
                {Array.from(new Set([data.timeZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])).map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <label className="confirm-key">
              <input
                type="checkbox"
                checked={data.alerts}
                onChange={(e) => edit({ ...data, alerts: e.target.checked })}
              />
              Project notifications
            </label>
            <footer>
              <button className="action" type="button" onClick={() => run(load)}>
                Reset
              </button>
              <button className="action primary">Save changes</button>
            </footer>
          </fieldset>
        </form>
      )}
      {project.permissions?.deleteProject && (
        <details>
          <summary>Project removal</summary>
          <p>Deleting this project permanently removes its stored metrics.</p>
          <button className="action danger" onClick={remove}>
            Delete project
          </button>
        </details>
      )}
    </section>
  );
}
export function Confidence({
  data,
  connect,
  evidence,
}: {
  data: Overview;
  connect: (s: Source) => void;
  evidence: () => void;
}) {
  const q = data.quality;
  return (
    <>
      <div className="team-totals">
        {[
          [
            q.accepted != null
              ? 'Accepted this period'
              : data.metrics.apiRequests != null
                ? 'API requests'
                : data.metrics.pageviews != null
                  ? 'Page views'
                  : 'Accepted this period',
            q.accepted ?? data.metrics.apiRequests ?? data.metrics.pageviews,
          ],
          ['Lifetime duplicates', q.duplicate],
          ['Lifetime invalid', q.invalid],
        ].map(([label, n]) => (
          <article key={label}>
            <ShieldCheck />
            <span>{label}</span>
            <strong>{n ?? '—'}</strong>
          </article>
        ))}
      </div>
      <section className="live-panel">
        <h2>Source coverage</h2>
        {(['web', 'api'] as const).map((k) => {
          const s = String(data.sourceStatus?.[k] || 'unknown');
          return (
            <button key={k} className="source-row" onClick={() => connect(k)}>
              {k === 'web' ? <Globe2 /> : <Terminal />}
              <span>
                <strong>{k === 'web' ? 'Website' : 'API'}</strong>
                {s.replaceAll('-', ' ')}
              </span>
              Check connection
              <ArrowRight />
            </button>
          );
        })}
        <h3>
          Days with activity · {data.metrics.activeDays} / {data.days}
        </h3>
        <progress value={data.metrics.activeDays} max={data.days} />
        <p>Days with activity show when traffic was observed. They cannot prove every visit was measured.</p>
        <button className="action primary" onClick={evidence}>
          Inspect evidence
          <ArrowRight />
        </button>
      </section>
    </>
  );
}
export function Resources({
  support,
  connect,
  tour,
}: {
  support: boolean;
  connect: (s: Source) => void;
  tour: () => void;
}) {
  return (
    <section className="live-panel">
      <h2>{support ? 'Connection troubleshooting' : 'Setup guides'}</h2>
      {(['web', 'api'] as const).map((k) => (
        <button className="source-row" key={k} onClick={() => connect(k)}>
          {k === 'web' ? <BookOpen /> : <Terminal />}
          <span>
            <strong>{k === 'web' ? 'Website tracking' : 'API telemetry'}</strong>
            {k === 'web'
              ? 'Check the registered domain and install the script before the closing head tag.'
              : 'Set the endpoint and write key on your server. Import CDK before the HTTP server starts.'}
          </span>
          <ArrowRight />
        </button>
      ))}
      <button className="action" onClick={tour}>
        <Map />
        Take a tour
      </button>
    </section>
  );
}

export function AcceptInvitation({ onJoin, inline=false }: { onJoin: (id: string) => Promise<void>;inline?:boolean }) {
  const [token, edit] = useState('');
  const { run, busy, error } = useTask();
  const form = (<form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const r = await api<{ projectId: string }>(
              '/api/project-invitations/accept',
              request({ token: token.trim() }),
            );
            edit('');
            await onJoin(r.projectId);
          });
        }}
      >
        <label>
          Invitation key
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => edit(e.target.value)}
            required
          />
        </label>
        <button className="action primary" disabled={!token.trim() || busy}>
          Join project
        </button>
        {error}
      </form>);
  return inline ? <div className="accept-team">{form}</div> : <details className="accept-team"><summary>Join a project</summary>{form}</details>;
}

const templates = [
  {
    name: 'Project performance',
    detail: 'Website traffic and API usage',
    color: '#15803d',
    kind: 'both',
    icon: Layers3,
    sections: ['Website traffic', 'API performance', 'Data confidence'],
  },
  {
    name: 'Website engagement',
    detail: 'Page views, visitors and sessions',
    color: '#2563eb',
    kind: 'web',
    icon: Globe2,
    sections: ['Page views', 'Visitors', 'Session duration'],
  },
  {
    name: 'API reliability',
    detail: 'Request volume, errors and latency',
    color: '#d64d04',
    kind: 'api',
    icon: Braces,
    sections: ['Request volume', 'Response codes', 'Latency percentiles'],
  },
] as const;
export function Templates({ choose }: { choose?: (kind: string, name: string) => void }) {
  const [selected, inspect] = useState<number | null>(null);
  return (
    <div className="template-gallery">
      <div className="flow-line">
        <h2>Report templates</h2>
        <span>{choose ? 'Choose a starting point' : 'Preview the sections in each report'}</span>
      </div>
      <div className="template-options">
        {templates.map(({ icon: Icon, name, detail, color, kind }, i) => (
          <button
            key={name}
            type="button"
            style={{ '--tint': color } as CSSProperties}
            aria-expanded={selected === i}
            onClick={() => inspect(selected === i ? null : i)}
          >
            <div className="paper-art" aria-hidden="true">
              <div>
                <Icon />
                <i />
                <i />
                {kind === 'api' ? (
                  <svg viewBox="0 0 150 36">
                    <path
                      d="M1 34L12 26 23 31 33 16 41 21 50 13 73 29 85 17 99 21 106 4 120 16 137 9 149 2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    />
                  </svg>
                ) : kind === 'web' ? (
                  <span />
                ) : (
                  <section>
                    {[20, 42, 29, 65, 51, 45, 78, 68, 82, 96, 68, 89].map((h, k) => (
                      <b key={k} style={{ height: h + '%' }} />
                    ))}
                  </section>
                )}
              </div>
            </div>
            <div className="template-title">
              <strong>{name}</strong>
              <ChevronRight />
            </div>
            <p>{detail}</p>
          </button>
        ))}
      </div>
      {selected !== null && (
        <div className="template-detail">
          <strong>{templates[selected].name}</strong>
          {templates[selected].sections.map((t) => (
            <span key={t}>
              <Check />
              {t}
            </span>
          ))}
          {choose ? (
            <button
              className="action primary"
              onClick={() => choose(templates[selected].kind, templates[selected].name)}
            >
              Use template <ArrowRight />
            </button>
          ) : (
            <span>Requires a project</span>
          )}
        </div>
      )}
    </div>
  );
}
