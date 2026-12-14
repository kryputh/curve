import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { TrafficChart } from './ActivityChart';
import { OperatorKeys } from '../ServicePanels';
import { WebHistory } from './WebHistory';
import { customReportingPeriod } from './reportingPeriod';
import { ProjectComparison } from '../ProjectComparison';
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  CircleHelp,
  Code2,
  Copy,
  Database,
  FileCheck2,
  Globe2,
  Layers3,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';

import { Workspace, route, type View } from './Workspace';
import { FirstVisit, PeriodPicker } from './FirstVisit';
import { ProjectSetup, type Source } from './ProjectSetup';
import {ConnectionHub} from '../components/ConnectionHub';
import { Connections, Directory, Performance } from './Collection';
import { Reports, Team, Settings, Confidence, Resources, AcceptInvitation } from './Management';

export type Project = {
  accessRole?: string;
  permissions?: Record<string, boolean>;
  id: string;
  name: string;
  domain: string;
  network: string;
  isDemo: boolean;
  createdAt: string;
  umamiWebsiteId?: string;
  enrollment?: 'approved' | 'pending';
};
type Session = { user: { role: 'operator' | 'tenant'; name: string }; mode: string };
type StatusCount = { status: number; count: number };
type Breakdown = { name: string; events?: number; views?: number; count?: number };
type Web = {
  visitors?: number;
  bounceRate?: number;
  avgDuration?: number;
  countries?: Breakdown[];
  devices?: Breakdown[];
  browsers?: Breakdown[];
  referrers?: Breakdown[];
};
type Event = {
  id: string;
  type: string;
  path: string;
  status?: number;
  duration?: number;
  timestamp: string;
  source: string;
  disposition: string;
};
export type Overview = {
  project: Project;
  days: number;
  metrics: {
    pageviews: number;
    apiRequests: number;
    acceptedEvents: number;
    excludedEvents: number;
    errorRate: number;
    p95Latency: number | null;
    p50Latency?: number | null;
    activeDays: number;
  } & Web;
  web?: Web;
  series: { date: string; web: number; api: number }[];
  pages: { path: string; views: number }[];
  statusCodes: StatusCount[];
  endpoints: {
    path: string;
    requests: number;
    statusCodes: StatusCount[];
    errorRate: number;
    p95Latency: number | null;
    p50Latency?: number | null;
  }[];
  sources: Breakdown[];
  quality: {
    duplicate: number;
    bot: number;
    invalid: number;
    accepted: number;
    coverageDays: number;
    lastEventAt: string | null;
  };
  recentEvents: Event[];
  methodology: { version: string; notes: string[] };
  sourceStatus?: Record<string, unknown>;
};
export type Integration = {
  script: string | null;
  canProvision: boolean;
  serverExample: string;
  endpoint: string;
  privacyNotes: string[];
};
type Evidence = {
  digest?: string | Record<string, unknown>;
  generatedAt?: string;
  limitations?: string[];
  [key: string]: unknown;
};
const number = (n?: number | null) =>
  n === undefined || n === null ? '—' : new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(n);
const percent = (n?: number | null) => (n === undefined || n === null ? '—' : `${number(n)}%`);
const dateText = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'No events yet';
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  if (response.status === 401) window.dispatchEvent(new window.Event('curve:expired'));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || data.message || `Request failed (${response.status})`);
  }
  return response.json();
}

const BreakdownCard = memo(function BreakdownCard({
  title,
  data,
  label = 'Events',
}: {
  title: string;
  data?: Breakdown[];
  label?: string;
}) {
  const max = Math.max(1, ...(data || []).map((d) => d.events ?? d.views ?? d.count ?? 0));
  return (
    <section className="panel breakdown">
      <div className="panel-title">
        <h3>{title}</h3>
        <span>{label}</span>
      </div>
      {data?.length ? (
        data.slice(0, 6).map((row, i) => {
          const count = row.events ?? row.views ?? row.count ?? 0;
          return (
            <div className="breakdown-row" key={`${row.name}-${i}`}>
              <div className="breakdown-fill" style={{ width: `${(count / max) * 100}%` }} />
              <span>{row.name}</span>
              <strong>{number(count)}</strong>
            </div>
          );
        })
      ) : (
        <div className="empty-small">No data for this period.</div>
      )}
    </section>
  );
});

export default function DevelopmentApp() {
  const [view, setView] = useState<View>(route);
  const [account, setAccount] = useState('Developer');
  const [configuring,setConfiguring]=useState(false);
  const [source, setSource] = useState<Source>('web');
  const [reportOpen, setReportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [tour, setTour] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(() => {
    try {
      return sessionStorage.getItem('curve.activeProject') || '';
    } catch {
      return '';
    }
  });
  const [role, setRole] = useState<'operator' | 'tenant'>('operator');
  const [days, setDays] = useState(30);
  const [range, setRange] = useState<ReturnType<typeof customReportingPeriod> | null>(null);
  const reportingQuery = view === 'Integrations' ? 'days=1' : range?.query || `days=${days}`;

  const [overview, setOverview] = useState<Overview | null>(null);
  const [integration, setIntegration] = useState<Integration | null>(null);
  const [connectingWeb, setConnectingWeb] = useState(false);
  const selectedProjectRef = useRef(projectId);
  selectedProjectRef.current = projectId;
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [booted, setBooted] = useState(false);
  useEffect(() => {
    try {
      if (projectId && booted) sessionStorage.setItem('curve.activeProject', projectId);
    } catch {}
  }, [projectId, booted]);
  const [serviceMode, setServiceMode] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [register, setRegister] = useState(false);
  const [selectedMode, setMode] = useState<Source | null>(null);

  const [creatingProject, showSetup] = useState(false);
  const guardSetup = useRef(false);
  const previous = useRef<View>('Overview');
  const [toast, setToast] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [comparisons, setComparisons] = useState<Overview[]>([]);
  const [projectSearch, setProjectSearch] = useState('');
  const [comparing, setComparing] = useState(false);
  const [issuedKey, setIssuedKey] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const fetchController = useRef<AbortController | null>(null);

  const loadProjects = useCallback(async () => {
    const result = await api<{ projects: Project[] }>('/api/projects');
    setProjects(result.projects);
    setProjectId((id) => (result.projects.some((p) => p.id === id) ? id : result.projects[0]?.id || ''));
  }, []);
  const enterDemo = useCallback(
    async (nextRole: 'operator' | 'tenant') => {
      fetchController.current?.abort();
      setBooted(false);
      setLoading(true);
      setError('');
      setOverview(null);
      try {
        await api('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: nextRole }) });
        setRole(nextRole);
        setAccount(nextRole);
        await loadProjects();
        setBooted(true);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [loadProjects],
  );
  const initialize = useCallback(async () => {
    try {
      const health = await api<{ mode: string }>('/api/health');
      setDemoMode(health.mode === 'local-demo');
      setServiceMode(health.mode === 'service');
      const response = await fetch('/api/auth/me');
      if (response.status === 401 && health.mode === 'local-demo') return enterDemo('tenant');
      if (response.status === 401 && health.mode === 'service') return;
      if (!response.ok) throw new Error('Could not load your session.');
      const session: Session = await response.json();
      setRole(session.user.role);
      setAccount(session.user.name || session.user.role);
      await loadProjects();
      setBooted(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [enterDemo, loadProjects]);
  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (!serviceMode || !booted) return;
    const expired = () => {
      fetchController.current?.abort();
      setBooted(false);
      setProjects([]);
      setProjectId('');
      setOverview(null);
      showSetup(false);
      setIssuedKey('');
      setIntegration(null);
      setEvidence(null);
      setView('Overview');
      setTour(false);
      setError('Your session expired. Sign in again.');
    };
    window.addEventListener('curve:expired', expired);
    return () => window.removeEventListener('curve:expired', expired);
  }, [serviceMode, booted]);
  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const session = await api<Session>(register ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setRole(session.user.role);
      setAccount(session.user.name || session.user.role);
      await loadProjects();
      setBooted(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function approveProject(id: string) {
    setError('');
    try {
      await api(`/api/projects/${id}/approve`, { method: 'POST' });
      await loadProjects();
      setToast('Project approved');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function connectWeb() {
    const id = projectId;
    setConnectingWeb(true);
    setError('');
    try {
      await api(`/api/projects/${id}/web`, { method: 'POST' });
      const details = await api<Integration>(`/api/projects/${id}/integration`);
      await loadProjects();
      if (selectedProjectRef.current === id) {
        setIntegration(details);
        setToast('Website registered. Install the script to start measuring.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setConnectingWeb(false);
    }
  }

  async function signOut() {
    await api('/api/auth/logout', { method: 'POST' });
    fetchController.current?.abort();
    setBooted(false);
    setLoading(false);
    setProjects([]);
    setProjectId('');
    setOverview(null);
    setView('Overview');
    setAccount('');
    setIssuedKey('');
    setIntegration(null);
    setEvidence(null);
    setTour(false);
    showSetup(false);
    setComparisons([]);
    setError('');
  }

  const load = useCallback(async () => {
    if (!projectId || !booted) return;
    fetchController.current?.abort();
    const controller = new AbortController();
    fetchController.current = controller;
    setLoading(true);
    try {
      const data = await api<Overview>(`/api/projects/${projectId}/overview?${reportingQuery}`, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setOverview(data);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError((err as Error).message);
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [projectId, reportingQuery, booted]);
  useEffect(() => {
    setOverview(null);
    setIntegration(null);
    void load();
    return () => fetchController.current?.abort();
  }, [load]);
  useEffect(() => {
    setEvidence(null);
    setIntegration(null);
    if (!projectId) return;
    const controller = new AbortController();
    const handleError = (err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    };
    if (view === 'Integrations')
      api<Integration>(`/api/projects/${projectId}/integration`, { signal: controller.signal })
        .then((data) => {
          if (!controller.signal.aborted) setIntegration(data);
        })
        .catch(handleError);
    if (view === 'Evidence room')
      api<Evidence>(`/api/projects/${projectId}/evidence?${reportingQuery}`, { signal: controller.signal })
        .then((data) => {
          if (!controller.signal.aborted) setEvidence(data);
        })
        .catch(handleError);
    return () => controller.abort();
  }, [view, projectId, reportingQuery]);
  useEffect(() => {
    if (view !== 'Projects' || !booted) return;
    const controller = new AbortController();
    setComparing(true);
    setComparisons([]);
    const queue = [...projects];
    const results: Overview[] = [];
    const worker = async () => {
      while (queue.length && !controller.signal.aborted) {
        const p = queue.shift()!;
        results.push(
          await api<Overview>(`/api/projects/${p.id}/overview?${reportingQuery}`, { signal: controller.signal }),
        );
      }
    };
    Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker))
      .then(() => {
        if (!controller.signal.aborted) setComparisons(results);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setComparing(false);
      });
    return () => controller.abort();
  }, [view, reportingQuery, projects, booted]);
  useEffect(() => {
    setIssuedKey('');
  }, [projectId, role]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast('Copied to clipboard');
    } catch {
      setToast('Clipboard unavailable. Select and copy the text.');
    }
  }
  async function download(kind: 'evidence' | 'export') {
    try {
      const res = await fetch(`/api/projects/${projectId}/${kind}?${reportingQuery}`);
      if (!res.ok) throw new Error('Export could not be created.');
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `curve-${projectId}-${range ? `${range.from}_${range.to}` : `${days}d`}.${kind === 'evidence' ? 'json' : 'csv'}`;
      link.click();
      URL.revokeObjectURL(url);
      setToast('Your export is ready');
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function changeKey(action: 'rotate' | 'revoke') {
    const message =
      action === 'rotate'
        ? 'Rotate this project’s API key? The existing key will stop working immediately. Update your exporter with the replacement.'
        : 'Revoke this project’s API key? API metric ingestion will stop until you rotate a new key.';
    if (!window.confirm(message)) return;
    setKeyBusy(true);
    setError('');
    setIssuedKey('');
    try {
      const result = await api<{ apiKey?: string }>(
        `/api/projects/${projectId}/keys${action === 'rotate' ? '/rotate' : ''}`,
        { method: action === 'rotate' ? 'POST' : 'DELETE' },
      );
      if (selectedProjectRef.current !== projectId) return;
      if (result.apiKey) setIssuedKey(result.apiKey);
      setToast(action === 'rotate' ? 'API key rotated. Save it now.' : 'API key revoked');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setKeyBusy(false);
    }
  }
  async function removeProject() {
    if (!window.confirm(`Remove ${project?.name} and all its stored metrics? This cannot be undone.`)) return;
    setError('');
    try {
      await api(`/api/projects/${projectId}`, { method: 'DELETE' });
      setOverview(null);
      await loadProjects();
      setToast('Project and stored metrics removed');
    } catch (err) {
      setError((err as Error).message);
    }
  }
  const project = projects.find((p) => p.id === projectId);
  const web = { ...overview?.metrics, ...overview?.web };
  const webStatus = String((overview?.project.id === projectId && overview?.sourceStatus?.web) || 'unknown');
  const apiStatus = String((overview?.project.id === projectId && overview?.sourceStatus?.api) || 'unknown');
  const webAvailable = webStatus === 'synthetic' || webStatus === 'connected';
  const apiAvailable = apiStatus === 'synthetic' || apiStatus === 'connected';
  const mode = selectedMode ?? (apiAvailable && !webAvailable ? 'api' : 'web');
  const setupLocked = () => {
    if (!creatingProject || !guardSetup.current) return false;
    setError('Finish saving your private key before leaving this page.');
    if (window.location.hash !== '#projects') history.replaceState(null, '', '#projects');
    return true;
  };
  const selectView = (next: View) => {
    if (setupLocked()) return;
    showSetup(false);
    setConfiguring(false);
    setView(next);
    setReportOpen(false);
    setInviteOpen(false);
    setError('');
    setIssuedKey('');
  };
  const connect = (next: Source) => {
    setSource(next);
    setMode(next);
    selectView('Integrations');
    setConfiguring(true);
  };
  const action = (key: string) => {
    if (key === 'add-project') {
      if (creatingProject) {
        setupLocked();
        return;
      }
      previous.current = view;
      selectView('Projects');
      setTour(false);
      guardSetup.current = false;
      showSetup(true);
      return;
    }
    if (!project) {
      selectView(key === 'generate-report' ? 'Reports' : 'Integrations');
      return;
    }
    if (key === 'generate-report') {
      selectView('Reports');
      setReportOpen(!!project.permissions?.configure);
      return;
    }
    if (key === 'invite') {
      selectView('Team & access');
      setInviteOpen(true);
      return;
    }
    if (view === 'Integrations') {
      setSource(configuring ? (source==='web'?'api':'web') : (webAvailable?'api':'web'));
      setConfiguring(true);
      return;
    }
    connect(view === 'API analytics' ? 'api' : 'web');
  };
  const switchProject = (id: string, next: View = 'Overview') => {
    if (setupLocked()) return;
    setProjectId(id);
    setMode(null);
    selectView(next);
  };
  const refresh = async () => {
    await loadProjects();
    await load();
  };
  useEffect(() => {
    if (
      !projectId ||
      !booted ||
      creatingProject ||
      !['Overview', 'Integrations', 'Web analytics', 'API analytics'].includes(view)
    )
      return;
    const timer = setInterval(() => {
      if (!document.hidden && !loading) void load();
    }, 60000);
    return () => clearInterval(timer);
  }, [view, projectId, booted, creatingProject, load, loading]);

  if (serviceMode && !booted)
    return (
      <main className="account-screen live-ui">
        <section className="login-card">
          <img width={34} alt="Curve" src="/curve-mark.svg" />
          <h1>{register ? 'Create a Curve account' : 'Sign in to Curve'}</h1>
          <form onSubmit={signIn}>
            <label>
              Username
              <input name="username" autoComplete="username" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="action primary full" disabled={loading}>
              {register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <button
            className="text-link"
            onClick={() => {
              setRegister(!register);
              setError('');
            }}
          >
            {register ? 'Already registered? Sign in' : 'Register as a project owner'}
          </button>
        </section>
      </main>
    );

  if (!booted)
    return (
      <main className="live-ui live-wait">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="action" onClick={initialize}>
              Try again
            </button>
          </>
        ) : (
          'Opening Curve…'
        )}
      </main>
    );
  const analysis = ['Overview', 'Web analytics', 'API analytics', 'Evidence room', 'Data confidence'].includes(
    view,
  );
  const current = overview?.project.id === projectId ? overview : null;
  const docs = view === 'Documentation' || view === 'Support';
  const isDirectory = view === 'Projects';
  return (
    <Workspace
      setup={creatingProject}
      account={account}
      role={role === 'operator' ? 'Operator' : project?.accessRole || 'Project owner'}
      logout={serviceMode ? () => void signOut().catch((e) => setError(e.message)) : undefined}
      view={view}
      select={selectView}
      source={source}
      configuring={configuring}
      project={project}
      projects={projects}
      comparisons={comparisons}
      action={action}
      change={switchProject}
      tour={tour}
      setTour={setTour}
      problem={setError}
      query={reportingQuery}
    >
      {creatingProject ? (
        <>
          {error && (
            <div className="live-error" role="alert">
              {error}
            </div>
          )}
          <ProjectSetup
            projects={projects}
            guard={guardSetup}
            cancel={() => selectView(previous.current)}
            refresh={loadProjects}
            complete={(item, next) => {
              setProjects((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item]));
              guardSetup.current = false;
              showSetup(false);
              setSource(next);
              setProjectId(item.id);
              setMode(next);
              connect(next);
            }}
          />
        </>
      ) : (
        <>
          {error && (
            <div className="live-error" role="alert">
              {error}
              {analysis && !current && (
                <button
                  onClick={() => {
                    setError('');
                    void load();
                  }}
                >
                  Retry
                </button>
              )}
              <button onClick={() => setError('')} aria-label="Dismiss error">
                <X />
              </button>
            </div>
          )}
          {demoMode && (
            <button className="action" onClick={() => void enterDemo(role === 'operator' ? 'tenant' : 'operator')}>
              Switch demo role
            </button>
          )}
          {project?.isDemo && <p className="live-demo">Design preview · Synthetic activity</p>}
          {view === 'Team & access' && (
            <AcceptInvitation
              onJoin={async (id) => {
                await loadProjects();
                switchProject(id);
              }}
            />
          )}
          {docs ? (
            <Resources
              support={view === 'Support'}
              connect={connect}
              tour={() => {
                selectView('Overview');
                setTour(true);
              }}
            />
          ) : (
            <div className="live-stack" key={(project?.id || 'start') + view}>
              {(analysis || isDirectory) && (
                <>
                  <div className="flow-line period-line">
                    <h2>
                      {isDirectory
                        ? 'Project directory'
                        : view === 'Overview'
                          ? 'Performance'
                          : view === 'Web analytics'
                            ? 'Website traffic'
                            : view === 'API analytics'
                              ? 'Service performance'
                              : view === 'Data confidence'
                                ? 'Collection health'
                                : 'Review period'}
                    </h2>
                    <div className="flow-tools">
                      {view === 'Overview' && (
                        <button className="action" onClick={() => setTour(true)}>
                          <CircleHelp />
                          Take a tour
                        </button>
                      )}
                      <PeriodPicker
                        days={days}
                        range={range}
                        change={(d, r) => {
                          setRange(r);
                          if (!r) setDays(d);
                          setError('');
                        }}
                      />
                      {project && !isDirectory && (
                        <button
                          className="action"
                          disabled={loading}
                          onClick={() => {
                            setError('');
                            void load();
                          }}
                          aria-label="Refresh analytics"
                        >
                          <RefreshCw />
                        </button>
                      )}
                      {project && analysis && view !== 'Overview' && (
                        <button className="action" onClick={() => void download('export')}>
                          <ArrowDownToLine />
                          CSV
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
              {!project ? (
                <FirstVisit
                  days={range?.days ?? days}
                  view={view}
                  create={() => action('add-project')}
                  account={account}
                  navigate={selectView}
                  join={async (id) => {
                    await loadProjects();
                    switchProject(id);
                  }}
                />
              ) : (
                <>
                  {isDirectory && (
                    <>
                      <Directory
                        projects={projects}
                        rows={comparisons}
                        busy={comparing}
                        change={switchProject}
                        approve={role === 'operator' ? approveProject : undefined}
                      />
                      <details className="live-panel">
                        <summary>Compare project metrics</summary>{' '}
                        <ProjectComparison
                          rows={comparisons}
                          loading={comparing}
                          search={projectSearch}
                          onSearch={setProjectSearch}
                          onSelect={(id, source) => {
                            setProjectId(id);
                            selectView(source === 'web' ? 'Web analytics' : 'API analytics');
                          }}
                        />
                      </details>
                      {role === 'operator' && (
                        <details className="live-panel">
                          <summary>Operator read keys</summary>
                          <OperatorKeys />
                        </details>
                      )}
                    </>
                  )}
                  {analysis && !current && !error && <p role="status">Loading analytics...</p>}
                  {analysis && current && overview && (
                    <>
                      {['Overview', 'Web analytics', 'API analytics'].includes(view) && (
                        <Performance view={view} data={current} navigate={selectView} connect={connect} />
                      )}
                      {(view === 'Overview' || view === 'Web analytics' || view === 'API analytics') && (
                        <>
                          <section className="panel traffic-panel">
                            <div className="panel-header">
                              <div>
                                <h2>Activity over time</h2>
                                <p>
                                  {view === 'API analytics' || (view === 'Overview' && mode === 'api')
                                    ? 'Accepted API request observations'
                                    : 'Accepted page views'}{' '}
                                  across the selected period
                                </p>
                              </div>
                              {view === 'Overview' ? (
                                <div className="chart-tabs">
                                  <button
                                    className={mode === 'web' ? 'active' : ''}
                                    onClick={() => setMode('web')}
                                  >
                                    <i />
                                    Web
                                  </button>
                                  <button
                                    className={mode === 'api' ? 'active' : ''}
                                    onClick={() => setMode('api')}
                                  >
                                    <i />
                                    API
                                  </button>
                                </div>
                              ) : (
                                <span className="subtle-badge">Daily totals</span>
                              )}
                            </div>
                            {(
                              view === 'API analytics' || (view === 'Overview' && mode === 'api')
                                ? apiAvailable
                                : webAvailable
                            ) ? (
                              <TrafficChart
                                series={overview.series}
                                mode={view === 'API analytics' ? 'api' : view === 'Web analytics' ? 'web' : mode}
                              />
                            ) : (
                              <div className="chart-unavailable">
                                <Activity size={24} />
                                <h3>No activity for these dates</h3>
                                <button
                                  className="action primary"
                                  onClick={() =>
                                    connect(
                                      view === 'API analytics' ? 'api' : view === 'Web analytics' ? 'web' : mode,
                                    )
                                  }
                                >
                                  Check connection
                                  <ArrowRight />
                                </button>
                              </div>
                            )}
                            {((view === 'Overview' ? mode : view === 'Web analytics' ? 'web' : 'api') === 'web'
                              ? webAvailable
                              : apiAvailable) && (
                              <div className="chart-footer">
                                <span>
                                  <span className="tiny-dot" />
                                  {project?.isDemo
                                    ? 'Synthetic sample activity'
                                    : overview.quality.lastEventAt
                                      ? 'Received activity'
                                      : 'Waiting for data'}
                                </span>
                                <span>
                                  {overview.quality.lastEventAt
                                    ? 'Last event ' + dateText(overview.quality.lastEventAt)
                                    : 'No events'}{' '}
                                  <span className="footer-dot">·</span> UTC reporting
                                </span>
                              </div>
                            )}
                          </section>
                        </>
                      )}
                      {view === 'Overview' && (
                        <>
                          <div className="overview-lower">
                            <section className="panel pages-panel">
                              <div className="panel-header">
                                <div>
                                  <h2>Top pages</h2>
                                  <p>Most viewed paths</p>
                                </div>
                                <button className="text-link" onClick={() => selectView('Web analytics')}>
                                  View web analytics <ArrowUpRight size={14} />
                                </button>
                              </div>
                              <div className="table-wrap">
                                <table>
                                  <thead>
                                    <tr>
                                      <th>Page path</th>
                                      <th className="align-right">Views</th>
                                      <th className="share-column">Share</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {overview.pages.slice(0, 5).map((row) => (
                                      <tr key={row.path}>
                                        <td>
                                          <span className="path-text">{row.path}</span>
                                        </td>
                                        <td className="align-right">{number(row.views)}</td>
                                        <td>
                                          <div className="mini-bar">
                                            <i
                                              style={{
                                                width: `${Math.min(100, (row.views / Math.max(1, overview.metrics.pageviews)) * 100)}%`,
                                              }}
                                            />
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                {!overview.pages.length && (
                                  <div className="empty-small">No page views received.</div>
                                )}
                              </div>
                            </section>
                            <section className="panel quality-panel">
                              <div className="panel-header">
                                <div>
                                  <h2>Collection quality</h2>
                                  <p>Observed activity and exclusions.</p>
                                </div>
                                <ShieldCheck size={21} />
                              </div>
                              <div className="quality-number">
                                {number(
                                  overview.metrics.acceptedEvents ??
                                    overview.metrics.apiRequests ??
                                    overview.metrics.pageviews,
                                )}
                                <p>
                                  {overview.metrics.acceptedEvents != null
                                    ? 'Accepted requests and views'
                                    : apiAvailable
                                      ? 'API requests'
                                      : webAvailable
                                        ? 'Page views'
                                        : 'No observations'}{' '}
                                  · selected period
                                </p>
                              </div>
                              <div className="quality-scope">
                                <span>
                                  <i className="tiny-dot excluded" />
                                  {number(overview.metrics.excludedEvents)} excluded metric data points · lifetime
                                </span>
                                <p>
                                  Different scopes and units. Exclusions are shown separately, not as an acceptance
                                  percentage.
                                </p>
                              </div>
                              <button className="quality-link" onClick={() => selectView('Evidence room')}>
                                Inspect the evidence <ArrowRight size={16} />
                              </button>
                            </section>
                          </div>
                        </>
                      )}
                      {view === 'Web analytics' && (
                        <div className="breakdown-grid">
                          <BreakdownCard
                            title="Top pages"
                            data={overview.pages.map((p) => ({ name: p.path, events: p.views }))}
                            label="Views"
                          />
                          <BreakdownCard title="Referrers" data={web.referrers} />
                          <BreakdownCard title="Countries" data={web.countries} />
                          <BreakdownCard title="Devices" data={web.devices} />
                          <BreakdownCard title="Browsers" data={web.browsers} />
                          <section className="panel info-card">
                            <ShieldCheck size={24} />
                            <h3>A lighter footprint</h3>
                            <p>
                              Visitor and session metrics carry the privacy limitations of the connected Umami
                              source. Missing data is shown as unavailable, never inferred.
                            </p>
                            <button className="text-link" onClick={() => selectView('Evidence room')}>
                              Read methodology <ArrowRight size={14} />
                            </button>
                          </section>
                        </div>
                      )}
                      {view === 'API analytics' && (
                        <BreakdownCard
                          title="HTTP response codes"
                          label="Requests"
                          data={overview.statusCodes.map((code) => ({
                            name: String(code.status),
                            count: code.count,
                          }))}
                        />
                      )}
                      {view === 'API analytics' && (
                        <section className="panel">
                          <div className="panel-header">
                            <div>
                              <h2>Endpoint performance</h2>
                              <p>Normalized routes keep identifiers out of your reports.</p>
                            </div>
                            <span className="subtle-badge">OTel metrics</span>
                          </div>
                          <div className="table-wrap">
                            <table>
                              <thead>
                                <tr>
                                  <th>Route</th>
                                  <th>Requests</th>
                                  <th>HTTP statuses</th>
                                  <th>Error rate</th>
                                  <th>P50</th>
                                  <th>P95</th>
                                </tr>
                              </thead>
                              <tbody>
                                {overview.endpoints.map((row) => (
                                  <tr key={row.path}>
                                    <td>
                                      <code>{row.path}</code>
                                    </td>
                                    <td>{number(row.requests)}</td>
                                    <td>
                                      <details>
                                        <summary>{number(row.statusCodes.length)} codes</summary>
                                        <ul className="status-list">
                                          {row.statusCodes.map((code) => (
                                            <li key={code.status}>
                                              <code>{code.status}</code> <strong>{number(code.count)}</strong>
                                            </li>
                                          ))}
                                        </ul>
                                      </details>
                                    </td>
                                    <td>{percent(row.errorRate)}</td>
                                    <td>{number(row.p50Latency)} ms</td>
                                    <td>{number(row.p95Latency)} ms</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {!overview.endpoints.length && (
                              <div className="empty-small">
                                No API metrics received. Connect an OpenTelemetry exporter to get started.
                              </div>
                            )}
                          </div>
                          <div className="panel-footnote">
                            API metrics are authenticated tenant reports. Authentication does not independently
                            verify the underlying traffic.
                          </div>
                        </section>
                      )}

                      {view === 'Web analytics' && project && !project.isDemo && (
                        <WebHistory key={project.id} projectId={project.id} query={reportingQuery} />
                      )}

                      {view === 'Evidence room' && (
                        <>
                          <div className="flow-line">
                            <h2>Evidence record</h2>
                            <button className="action primary" onClick={() => void download('evidence')}>
                              Download evidence <ArrowDownToLine />
                            </button>
                          </div>
                          <div className="evidence-grid">
                            <section className="panel">
                              <div className="panel-header">
                                <div>
                                  <h2>Collection quality</h2>
                                  <p>Period totals and lifetime ingestion diagnostics</p>
                                </div>
                                <ShieldCheck size={20} />
                              </div>
                              <div className="quality-list">
                                {[
                                  {
                                    label: 'Accepted requests + views (period)',
                                    value: overview.quality.accepted,
                                    status: 'Included',
                                  },
                                  {
                                    label: 'Duplicate data points (lifetime)',
                                    value: overview.quality.duplicate,
                                    status: 'Excluded',
                                  },
                                  { label: 'Suspected bots', value: null, status: 'Unavailable' },
                                  {
                                    label: 'Invalid data points (lifetime)',
                                    value: overview.quality.invalid,
                                    status: 'Excluded',
                                  },
                                ].map((row) => (
                                  <div key={row.label}>
                                    <span>{row.label}</span>
                                    <strong>{number(row.value)}</strong>
                                    <span className={`pill ${row.status === 'Included' ? 'green' : ''}`}>
                                      {row.status}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </section>
                            <section className="panel methodology">
                              <div className="panel-header">
                                <div>
                                  <h2>Know the boundaries</h2>
                                  <p>Methodology {overview.methodology.version}</p>
                                </div>
                              </div>
                              <ul>
                                {overview.methodology.notes.map((note, i) => (
                                  <li key={i}>{note}</li>
                                ))}
                              </ul>
                              <p className="integrity-note">
                                An integrity digest detects changes to a report. It does not prove that traffic is
                                human or independently verified.
                              </p>
                            </section>
                          </div>
                          <section className="panel digest-panel">
                            <div>
                              <span className="eyebrow">REPORT INTEGRITY · SHA-256</span>
                              <code>
                                {typeof evidence?.digest === 'string'
                                  ? evidence.digest
                                  : evidence?.digest
                                    ? JSON.stringify(evidence.digest)
                                    : 'Preparing report digest…'}
                              </code>
                              <p>
                                Generated{' '}
                                {evidence?.generatedAt
                                  ? new Date(evidence.generatedAt).toLocaleString()
                                  : 'on export'}{' '}
                                · covers the exported report contents
                              </p>
                            </div>
                            <button
                              className="secondary-button"
                              disabled={!evidence}
                              onClick={() => void copy(JSON.stringify(evidence, null, 2))}
                            >
                              <Copy size={15} />
                              Copy report
                            </button>
                          </section>
                          <section className="panel">
                            <div className="panel-header">
                              <div>
                                <h2>Observation ledger</h2>
                                <p>Recent observations and how they were classified</p>
                              </div>
                              <select
                                aria-label="Filter event disposition"
                                value={eventFilter}
                                onChange={(e) => setEventFilter(e.target.value)}
                                className="filter-select"
                              >
                                <option value="all">All observations</option>
                                <option value="accepted">Accepted</option>
                                <option value="excluded">Excluded</option>
                              </select>
                            </div>
                            <div className="table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Route</th>
                                    <th>Type</th>
                                    <th>Source</th>
                                    <th>Disposition</th>
                                    <th>Received</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {overview.recentEvents
                                    .filter(
                                      (e) =>
                                        eventFilter === 'all' ||
                                        (eventFilter === 'accepted'
                                          ? e.disposition === 'accepted'
                                          : e.disposition !== 'accepted'),
                                    )
                                    .map((e, i) => (
                                      <tr key={`${e.id}-${i}`}>
                                        <td>
                                          <code>{e.path}</code>
                                        </td>
                                        <td>{e.type}</td>
                                        <td>{e.source}</td>
                                        <td>
                                          <span className={`pill ${e.disposition === 'accepted' ? 'green' : ''}`}>
                                            {e.disposition}
                                          </span>
                                        </td>
                                        <td>{dateText(e.timestamp)}</td>
                                      </tr>
                                    ))}
                                </tbody>
                              </table>
                              {!overview.recentEvents.length && (
                                <div className="empty-small">No observations in this period.</div>
                              )}
                            </div>
                          </section>
                        </>
                      )}

                      {view === 'Data confidence' && (
                        <Confidence
                          data={current}
                          connect={connect}
                          evidence={() => selectView('Evidence room')}
                        />
                      )}
                    </>
                  )}
                  {view==='Integrations' && !configuring && <ConnectionHub status={{website:webAvailable?'Connected':undefined,opentelemetry:apiAvailable?'Connected':undefined}} open={id=>{setSource(id==='website'?'web':'api');setConfiguring(true)}}/>}
                  {view === 'Integrations' && configuring && (<>
                    <div><button className="action" onClick={()=>setConfiguring(false)}>← All connections</button></div>
                    <Connections
                      key={source}
                      {...{
                        project,
                        source,
                        setSource,
                        connectWeb,
                        connectingWeb,
                        issuedKey,
                        changeKey,
                        keyBusy,
                        copy,
                      }}
                      integration={integration}
                      check={load}
                      loading={loading}
                      open={selectView}
                      webStatus={webStatus}
                      apiStatus={apiStatus}
                    /></>
                  )}
                  {view === 'Team & access' && (
                    <Team project={project} open={inviteOpen} setOpen={setInviteOpen} refresh={loadProjects} />
                  )}
                  {view === 'Reports' && <Reports project={project} open={reportOpen} setOpen={setReportOpen} />}
                  {view === 'Settings' && (
                    <Settings project={project} refresh={refresh} remove={removeProject} notify={setToast} />
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
      {toast && (
        <div className="live-toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </Workspace>
  );
}
